const { dbStore, saveDbStore } = require('../models/dataStore');
const auditStore = require('../models/auditStore');

// Role hierarchy (used only when merging legacy duplicates across collections)
const ROLE_PRIORITY = {
    ADMIN: 100,
    SUPER_ADMIN: 100,
    STAFF: 80,
    MEDMARG_STAFF: 80,
    DIAGNOSTIC_LAB: 70,
    SCAN_CENTER: 70,
    DOCTOR: 70,
    PHARMACY: 70,
    REFERRAL_PARTNER: 65,
    SALARIED_AGENT: 60,
    COLLECTION_AGENT: 60,
    FREELANCER_AGENT: 55,
    FREELANCE_AGENT: 55,
    PATIENT: 10,
    CUSTOMER: 10
};

const VALID_ROLES = [
    'PATIENT',
    'STAFF',
    'SALARIED_AGENT',
    'FREELANCER_AGENT',
    'DOCTOR',
    'DIAGNOSTIC_LAB',
    'SCAN_CENTER',
    'PHARMACY',
    'REFERRAL_PARTNER',
    'ADMIN'
];

function normalizeEmail(email) {
    if (!email || typeof email !== 'string') return '';
    return email.trim().toLowerCase();
}

function normalizePhoneDigits(phone) {
    if (!phone) return '';
    const digits = String(phone).replace(/[^0-9]/g, '');
    if (digits.length >= 10) return digits.slice(-10);
    return digits;
}

function normalizeRole(role) {
    const r = String(role || 'PATIENT').trim().toUpperCase();
    if (r === 'SUPER_ADMIN') return 'ADMIN';
    if (r === 'MEDMARG_STAFF' || r === 'RECEPTIONIST' || r === 'HOME_COLLECTION_INCHARGE' || r === 'FRONT_OFFICE_ASSISTANT') return 'STAFF';
    if (r === 'COLLECTION_AGENT' || r === 'AGENT' || r === 'SALARIED_PHLEBOTOMIST') return 'SALARIED_AGENT';
    if (r === 'FREELANCE_AGENT' || r === 'FREELANCE' || r === 'FREELANCER' || r === 'GIG_AGENT') return 'FREELANCER_AGENT';
    if (r === 'LAB') return 'DIAGNOSTIC_LAB';
    if (r === 'RADIOLOGY' || r === 'SCANS') return 'SCAN_CENTER';
    if (r === 'REFERRAL' || r === 'PARTNER' || r === 'HEALTHCARE_PARTNER' || r === 'NURSE_PARTNER') return 'REFERRAL_PARTNER';
    if (r === 'CUSTOMER') return 'PATIENT';
    return VALID_ROLES.includes(r) ? r : 'PATIENT';
}

function defaultOrgForRole(role) {
    switch (normalizeRole(role)) {
        case 'ADMIN': return 'MedMarg Platform Governance & Central Command';
        case 'STAFF': return 'MedMarg Central Operations Desk';
        case 'SALARIED_AGENT': return 'MedMarg In-House Fleet';
        case 'FREELANCER_AGENT': return 'MedMarg Freelance Phlebotomy Network';
        case 'DOCTOR': return 'MedMarg Partner Clinic (OPD)';
        case 'DIAGNOSTIC_LAB': return 'MedMarg Partner Diagnostic Lab';
        case 'SCAN_CENTER': return 'MedMarg Partner Scan & Radiology Center';
        case 'PHARMACY': return 'MedMarg Partner Pharmacy';
        case 'REFERRAL_PARTNER': return 'MedMarg Healthcare Referral Partner';
        default: return 'MedMarg Healthcare Patient Portal';
    }
}

function partnerCategoryToRole(category, type) {
    const combined = `${category || ''} ${type || ''}`.toUpperCase();
    if (combined.includes('LAB') || combined.includes('PATHO')) return 'DIAGNOSTIC_LAB';
    if (combined.includes('SCAN') || combined.includes('RADIOLOGY') || combined.includes('MRI')) return 'SCAN_CENTER';
    if (combined.includes('PHARMA') || combined.includes('CHEMIST')) return 'PHARMACY';
    return 'DOCTOR';
}

function uniqueStrings(arr) {
    return Array.from(new Set((arr || []).filter(Boolean)));
}

function ensureCollections() {
    if (!dbStore.users) dbStore.users = [];
    if (!dbStore.customers) dbStore.customers = [];
    if (!dbStore.staff) dbStore.staff = [];
    if (!dbStore.freelancers) dbStore.freelancers = [];
    if (!dbStore.salariedAgents) dbStore.salariedAgents = [];
    if (!dbStore.partnerQueue) dbStore.partnerQueue = [];
    if (!dbStore.referralPartners) dbStore.referralPartners = [];
}

function matchesIdentifier(record, emailLower, phone10, idLower) {
    if (!record) return false;
    const recEmail = normalizeEmail(record.email);
    const recPhone = normalizePhoneDigits(record.phone);
    const recId = record.id ? String(record.id).trim().toLowerCase() : '';
    const recUsername = record.username ? String(record.username).trim().toLowerCase() : '';

    if (idLower && (recId === idLower || (recUsername && recUsername === idLower))) return true;
    if (emailLower && recEmail && recEmail === emailLower) return true;
    if (phone10 && phone10.length === 10 && recPhone && recPhone === phone10) return true;
    return false;
}

/**
 * Finds any matching records across ALL 6 user collections without mutating data.
 */
function findAcrossAllCollections({ email, phone, id, identifier }) {
    ensureCollections();
    let emailLower = normalizeEmail(email);
    let phone10 = normalizePhoneDigits(phone);
    let idLower = id ? String(id).trim().toLowerCase() : '';

    if (identifier && !emailLower && !phone10 && !idLower) {
        const clean = String(identifier).trim();
        if (clean.includes('@')) {
            emailLower = normalizeEmail(clean);
        } else {
            const digits = normalizePhoneDigits(clean);
            if (digits.length === 10 && /^[+\d\s\-()]+$/.test(clean)) {
                phone10 = digits;
            } else {
                idLower = clean.toLowerCase();
            }
        }
    }

    const filterFn = (arr) => (arr || []).filter(r => matchesIdentifier(r, emailLower, phone10, idLower));

    return {
        users: filterFn(dbStore.users),
        customers: filterFn(dbStore.customers),
        staff: filterFn(dbStore.staff),
        freelancers: filterFn(dbStore.freelancers),
        salariedAgents: filterFn(dbStore.salariedAgents),
        partners: filterFn(dbStore.partnerQueue),
        referralPartners: filterFn(dbStore.referralPartners)
    };
}

/**
 * Checks if an email or 10-digit phone already exists anywhere in the platform.
 */
function findDuplicateAccount({ email, phone, excludeId }) {
    const matches = findAcrossAllCollections({ email, phone });
    const all = [
        ...matches.users.map(r => ({ source: 'users', role: normalizeRole(r.role), record: r })),
        ...matches.staff.map(r => ({ source: 'staff', role: 'STAFF', record: r })),
        ...matches.freelancers.map(r => ({ source: 'freelancers', role: 'FREELANCER_AGENT', record: r })),
        ...matches.salariedAgents.map(r => ({ source: 'salariedAgents', role: 'SALARIED_AGENT', record: r })),
        ...matches.partners.map(r => ({ source: 'partnerQueue', role: partnerCategoryToRole(r.category, r.type), record: r })),
        ...matches.referralPartners.map(r => ({ source: 'referralPartners', role: 'REFERRAL_PARTNER', record: r })),
        ...matches.customers.map(r => ({ source: 'customers', role: 'PATIENT', record: r }))
    ].filter(item => !excludeId || item.record.id !== excludeId);

    if (all.length === 0) return null;

    // Pick highest-priority match
    all.sort((a, b) => (ROLE_PRIORITY[b.role] || 0) - (ROLE_PRIORITY[a.role] || 0));
    return all[0];
}

/**
 * Resolves the canonical unified profile for a given email/phone/id/identifier
 * by inspecting all collections (dbStore.users takes precedence when explicitly set by admin).
 */
function resolveUnifiedUser({ email, phone, id, identifier }) {
    const matches = findAcrossAllCollections({ email, phone, id, identifier });

    const allRecords = [
        ...matches.users.map(r => ({ col: 'users', r })),
        ...matches.staff.map(r => ({ col: 'staff', r })),
        ...matches.freelancers.map(r => ({ col: 'freelancers', r })),
        ...matches.salariedAgents.map(r => ({ col: 'salariedAgents', r })),
        ...matches.partners.map(r => ({ col: 'partnerQueue', r })),
        ...matches.referralPartners.map(r => ({ col: 'referralPartners', r })),
        ...matches.customers.map(r => ({ col: 'customers', r }))
    ];

    if (allRecords.length === 0) return null;

    // Determine authoritative role:
    // 1. If a dbStore.users record has roleUpdatedByAdmin or explicit non-patient role, honor it first!
    // 2. Otherwise pick highest role across domain tables (staff, freelancers, salariedAgents, partners, users, customers)
    const primaryUserRec = matches.users[0] || null;
    let role = null;

    if (primaryUserRec && primaryUserRec.roleAssignedByAdmin) {
        role = normalizeRole(primaryUserRec.role);
    } else {
        const candidateRoles = [];
        matches.users.forEach(u => candidateRoles.push(normalizeRole(u.role)));
        matches.staff.forEach(() => candidateRoles.push('STAFF'));
        matches.freelancers.forEach(() => candidateRoles.push('FREELANCER_AGENT'));
        matches.salariedAgents.forEach(() => candidateRoles.push('SALARIED_AGENT'));
        matches.partners.forEach(p => candidateRoles.push(partnerCategoryToRole(p.category, p.type)));
        matches.referralPartners.forEach(() => candidateRoles.push('REFERRAL_PARTNER'));
        matches.customers.forEach(() => candidateRoles.push('PATIENT'));

        candidateRoles.sort((a, b) => (ROLE_PRIORITY[b] || 0) - (ROLE_PRIORITY[a] || 0));
        role = candidateRoles[0] || 'PATIENT';
    }

    const firstWith = (fn) => {
        for (const item of allRecords) {
            const v = fn(item.r);
            if (v !== undefined && v !== null && String(v).trim() !== '') return v;
        }
        return '';
    };

    const providers = [];
    allRecords.forEach(({ r }) => {
        if (Array.isArray(r.authProviders)) providers.push(...r.authProviders);
        if (r.authProvider) providers.push(r.authProvider);
        if (r.googleId) providers.push('google');
        if (r.appleUserId) providers.push('apple');
        if (r.password) providers.push('password');
    });

    const staffRec = matches.staff[0] || null;
    const custRec = matches.customers[0] || null;

    const resolvedId = (primaryUserRec && primaryUserRec.id) ||
        (staffRec && staffRec.id) ||
        (matches.freelancers[0] && matches.freelancers[0].id) ||
        (matches.salariedAgents[0] && matches.salariedAgents[0].id) ||
        (matches.partners[0] && matches.partners[0].id) ||
        (custRec && custRec.id);

    const password = (primaryUserRec && primaryUserRec.password) ||
        (staffRec && staffRec.password) ||
        (matches.freelancers[0] && matches.freelancers[0].password) ||
        (matches.salariedAgents[0] && matches.salariedAgents[0].password) ||
        '';

    const status = (primaryUserRec && primaryUserRec.status) ||
        (staffRec && staffRec.status) ||
        (matches.freelancers[0] && matches.freelancers[0].status) ||
        (matches.salariedAgents[0] && matches.salariedAgents[0].status) ||
        (matches.partners[0] && matches.partners[0].status) ||
        'Active';

    return {
        id: resolvedId,
        name: firstWith(r => r.name) || 'MedMarg User',
        email: normalizeEmail(firstWith(r => r.email)),
        phone: firstWith(r => r.phone),
        username: firstWith(r => r.username) || (normalizeEmail(firstWith(r => r.email)).split('@')[0] || resolvedId),
        password,
        hasPassword: Boolean(password),
        role,
        staffSubRole: (primaryUserRec && primaryUserRec.staffSubRole) || (staffRec && staffRec.roleCategory) || null,
        staffTitle: (staffRec && staffRec.role) || null,
        permissions: (primaryUserRec && primaryUserRec.permissions) || (staffRec && staffRec.permissions) || [],
        organization: (primaryUserRec && primaryUserRec.organization) ||
            (staffRec && staffRec.branch) ||
            defaultOrgForRole(role),
        picture: firstWith(r => r.picture || r.avatarUrl || r.avatar) || '',
        avatarUrl: firstWith(r => r.avatarUrl || r.picture || r.avatar) || '',
        googleId: firstWith(r => r.googleId) || '',
        appleUserId: firstWith(r => r.appleUserId) || '',
        authProviders: uniqueStrings(providers.length ? providers : ['password']),
        status,
        createdAt: firstWith(r => r.createdAt || r.appliedAt) || '',
        sourceCollections: uniqueStrings(allRecords.map(x => x.col)),
        primaryUserRecord: primaryUserRec,
        matches
    };
}

/**
 * Ensures a unified entry exists in dbStore.users for a given user identity and links provider metadata.
 * Non-destructive: merges fields into existing dbStore.users entry instead of creating duplicates.
 */
function upsertUnifiedUser({
    id,
    name,
    email,
    phone,
    password,
    role,
    organization,
    picture,
    googleId,
    appleUserId,
    provider,
    status,
    staffSubRole,
    permissions,
    roleAssignedByAdmin
}) {
    ensureCollections();
    const emailLower = normalizeEmail(email);
    const phone10 = normalizePhoneDigits(phone);

    let existing = dbStore.users.find(u =>
        (id && u.id === id) ||
        (emailLower && normalizeEmail(u.email) === emailLower) ||
        (phone10 && phone10.length === 10 && normalizePhoneDigits(u.phone) === phone10)
    );

    const normalizedRole = role ? normalizeRole(role) : null;

    if (existing) {
        if (name && (!existing.name || existing.name === 'Google User' || existing.name === 'MedMarg User')) {
            existing.name = name.trim();
        }
        if (emailLower && !existing.email) existing.email = emailLower;
        if (phone && normalizePhoneDigits(phone).length >= 10) existing.phone = phone.trim();
        if (password) existing.password = password;
        if (normalizedRole) existing.role = normalizedRole;
        if (roleAssignedByAdmin !== undefined) existing.roleAssignedByAdmin = roleAssignedByAdmin;
        if (organization) existing.organization = organization;
        if (picture) {
            existing.picture = picture;
            existing.avatarUrl = picture;
        }
        if (googleId) existing.googleId = googleId;
        if (appleUserId) existing.appleUserId = appleUserId;
        if (status) existing.status = status;
        if (staffSubRole !== undefined) existing.staffSubRole = staffSubRole;
        if (permissions) existing.permissions = permissions;

        const providers = Array.isArray(existing.authProviders) ? [...existing.authProviders] : [];
        if (existing.authProvider) providers.push(existing.authProvider);
        if (existing.password) providers.push('password');
        if (existing.googleId) providers.push('google');
        if (existing.appleUserId) providers.push('apple');
        if (provider) providers.push(provider);
        existing.authProviders = uniqueStrings(providers);
        existing.updatedAt = new Date().toISOString();
        return existing;
    }

    const finalRole = normalizedRole || 'PATIENT';
    const providers = [];
    if (provider) providers.push(provider);
    if (password) providers.push('password');
    if (googleId) providers.push('google');
    if (appleUserId) providers.push('apple');

    const newUser = {
        id: id || `USR-${Date.now().toString().slice(-6)}`,
        name: (name && name.trim()) || (emailLower ? emailLower.split('@')[0] : 'MedMarg User'),
        username: emailLower ? emailLower.split('@')[0] : (phone10 || `usr_${Date.now().toString().slice(-4)}`),
        email: emailLower,
        phone: phone ? phone.trim() : '',
        password: password || '',
        role: finalRole,
        roleAssignedByAdmin: Boolean(roleAssignedByAdmin),
        staffSubRole: staffSubRole || null,
        permissions: permissions || [],
        organization: organization || defaultOrgForRole(finalRole),
        picture: picture || '',
        avatarUrl: picture || '',
        googleId: googleId || '',
        appleUserId: appleUserId || '',
        authProvider: provider || (password ? 'password' : 'google'),
        authProviders: uniqueStrings(providers),
        status: status || 'Active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    dbStore.users.unshift(newUser);
    return newUser;
}

/**
 * Builds the complete, deduplicated All-Users Directory by merging all 6 collections non-destructively.
 */
function buildAllUsersDirectory() {
    ensureCollections();

    const groups = [];
    const emailToIndex = new Map();
    const phoneToIndex = new Map();
    const idToIndex = new Map();

    function registerRecord(record, sourceCollection, inferredRole, inferredProvider) {
        if (!record) return;
        const emailLower = normalizeEmail(record.email);
        const phone10 = normalizePhoneDigits(record.phone);
        const idStr = record.id ? String(record.id).trim() : '';

        let idx = -1;
        if (emailLower && emailToIndex.has(emailLower)) idx = emailToIndex.get(emailLower);
        else if (phone10 && phone10.length === 10 && phoneToIndex.has(phone10)) idx = phoneToIndex.get(phone10);
        else if (idStr && idToIndex.has(idStr)) idx = idToIndex.get(idStr);

        if (idx === -1) {
            idx = groups.length;
            groups.push({
                records: [],
                sources: new Set(),
                emails: new Set(),
                phones: new Set(),
                ids: new Set(),
                providers: new Set()
            });
        }

        const g = groups[idx];
        g.records.push({ source: sourceCollection, inferredRole, record });
        g.sources.add(sourceCollection);
        if (emailLower) {
            g.emails.add(emailLower);
            emailToIndex.set(emailLower, idx);
        }
        if (phone10 && phone10.length === 10) {
            g.phones.add(phone10);
            phoneToIndex.set(phone10, idx);
        }
        if (idStr) {
            g.ids.add(idStr);
            idToIndex.set(idStr, idx);
        }

        if (Array.isArray(record.authProviders)) record.authProviders.forEach(p => p && g.providers.add(p));
        if (record.authProvider) g.providers.add(record.authProvider);
        if (inferredProvider) g.providers.add(inferredProvider);
        if (record.googleId) g.providers.add('google');
        if (record.appleUserId) g.providers.add('apple');
        if (record.password) g.providers.add('password');
    }

    // Order matters: users first, then domain tables, then customers
    (dbStore.users || []).forEach(u => registerRecord(u, 'users', normalizeRole(u.role), null));
    (dbStore.staff || []).forEach(s => registerRecord(s, 'staff', 'STAFF', 'admin_created'));
    (dbStore.freelancers || []).forEach(f => registerRecord(f, 'freelancers', 'FREELANCER_AGENT', 'self_signup'));
    (dbStore.salariedAgents || []).forEach(a => registerRecord(a, 'salariedAgents', 'SALARIED_AGENT', 'admin_created'));
    (dbStore.partnerQueue || []).forEach(p => registerRecord(p, 'partnerQueue', partnerCategoryToRole(p.category, p.type), 'partner_signup'));
    (dbStore.referralPartners || []).forEach(rp => registerRecord(rp, 'referralPartners', 'REFERRAL_PARTNER', 'partner_signup'));
    (dbStore.customers || []).forEach(c => {
        const prov = (c.picture && c.picture.includes('googleusercontent')) || c.googleId ? 'google' : (c.authProvider || null);
        registerRecord(c, 'customers', 'PATIENT', prov);
    });

    let duplicateGroupsCount = 0;

    const unifiedList = groups.map(g => {
        const userRecs = g.records.filter(x => x.source === 'users');
        const staffRecs = g.records.filter(x => x.source === 'staff');
        const flRecs = g.records.filter(x => x.source === 'freelancers');
        const salRecs = g.records.filter(x => x.source === 'salariedAgents');
        const partRecs = g.records.filter(x => x.source === 'partnerQueue');
        const custRecs = g.records.filter(x => x.source === 'customers');

        const primaryUser = userRecs[0]?.record || null;

        // Detect real duplicates: >1 entry in same collection OR conflicting non-patient + patient records without unified user
        const hasDuplicateEntries = userRecs.length > 1 || custRecs.length > 1 || staffRecs.length > 1 || flRecs.length > 1;
        if (hasDuplicateEntries) duplicateGroupsCount++;

        let resolvedRole;
        if (primaryUser && primaryUser.roleAssignedByAdmin) {
            resolvedRole = normalizeRole(primaryUser.role);
        } else {
            const roles = g.records.map(x => normalizeRole(x.inferredRole));
            roles.sort((a, b) => (ROLE_PRIORITY[b] || 0) - (ROLE_PRIORITY[a] || 0));
            resolvedRole = roles[0] || 'PATIENT';
        }

        const pick = (fn) => {
            for (const item of g.records) {
                const v = fn(item.record);
                if (v !== undefined && v !== null && String(v).trim() !== '') return v;
            }
            return '';
        };

        const id = primaryUser?.id ||
            staffRecs[0]?.record?.id ||
            flRecs[0]?.record?.id ||
            salRecs[0]?.record?.id ||
            partRecs[0]?.record?.id ||
            custRecs[0]?.record?.id ||
            `USR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

        const hasPassword = g.records.some(x => Boolean(x.record.password));
        const providersArr = Array.from(g.providers);
        if (providersArr.length === 0) {
            providersArr.push(custRecs.length > 0 && !hasPassword ? 'google' : 'password');
        }

        const status = primaryUser?.status ||
            staffRecs[0]?.record?.status ||
            flRecs[0]?.record?.status ||
            salRecs[0]?.record?.status ||
            partRecs[0]?.record?.status ||
            'Active';

        return {
            id,
            allIds: Array.from(g.ids),
            name: pick(r => r.name) || 'MedMarg User',
            email: pick(r => normalizeEmail(r.email)),
            phone: pick(r => r.phone),
            role: resolvedRole,
            roleAssignedByAdmin: Boolean(primaryUser?.roleAssignedByAdmin),
            staffSubRole: primaryUser?.staffSubRole || staffRecs[0]?.record?.roleCategory || null,
            staffTitle: staffRecs[0]?.record?.role || null,
            permissions: primaryUser?.permissions || staffRecs[0]?.record?.permissions || [],
            organization: primaryUser?.organization || staffRecs[0]?.record?.branch || defaultOrgForRole(resolvedRole),
            city: pick(r => r.city) || 'Tirupati',
            picture: pick(r => r.picture || r.avatarUrl || r.avatar) || '',
            authProviders: providersArr,
            hasPassword,
            status,
            sourceCollections: Array.from(g.sources),
            recordCount: g.records.length,
            hasDuplicateEntries,
            createdAt: pick(r => r.createdAt || r.appliedAt || r.memberSince) || '',
            updatedAt: pick(r => r.updatedAt) || ''
        };
    });

    // Sort: Admins & Staff & Agents & Partners first or newest first — sort by updatedAt/createdAt desc, fallback by role priority
    unifiedList.sort((a, b) => {
        const prioDiff = (ROLE_PRIORITY[b.role] || 0) - (ROLE_PRIORITY[a.role] || 0);
        if (prioDiff !== 0) return prioDiff;
        return (a.name || '').localeCompare(b.name || '');
    });

    const roleCounts = {};
    VALID_ROLES.forEach(r => { roleCounts[r] = 0; });
    unifiedList.forEach(u => {
        roleCounts[u.role] = (roleCounts[u.role] || 0) + 1;
    });

    return {
        users: unifiedList,
        summary: {
            totalUsers: unifiedList.length,
            duplicateGroupsCount,
            googleUsers: unifiedList.filter(u => u.authProviders.includes('google')).length,
            appleUsers: unifiedList.filter(u => u.authProviders.includes('apple')).length,
            passwordUsers: unifiedList.filter(u => u.hasPassword).length,
            roleCounts
        }
    };
}

/**
 * Admin Action: Assign / change a user's role cleanly across collections.
 * Preserves existing history/records and ensures dbStore.users + domain collection stay in sync.
 */
function assignUserRole({
    targetId,
    email,
    phone,
    newRole,
    staffSubRole,
    staffTitle,
    permissions,
    organization,
    actor = 'Super Admin'
}) {
    ensureCollections();
    // If Admin picked MedMarg Staff -> Salaried Phlebotomist, route them cleanly to SALARIED_AGENT fleet console
    let normalizedRole = normalizeRole(newRole);
    if (normalizedRole === 'STAFF' && String(staffSubRole || '').toUpperCase() === 'SALARIED_PHLEBOTOMIST') {
        normalizedRole = 'SALARIED_AGENT';
    }
    const resolved = resolveUnifiedUser({ id: targetId, email, phone });

    if (!resolved) {
        return { error: 'User not found in directory.', status: 404 };
    }

    const oldRole = resolved.role;
    const effectiveOrg = organization || defaultOrgForRole(normalizedRole);

    // 1. Upsert into authoritative dbStore.users
    const unified = upsertUnifiedUser({
        id: resolved.id,
        name: resolved.name,
        email: resolved.email,
        phone: resolved.phone,
        password: resolved.password,
        role: normalizedRole,
        roleAssignedByAdmin: true,
        organization: effectiveOrg,
        picture: resolved.picture,
        googleId: resolved.googleId,
        appleUserId: resolved.appleUserId,
        status: resolved.status === 'SUSPENDED' ? 'SUSPENDED' : 'Active',
        staffSubRole: normalizedRole === 'STAFF'
            ? (staffSubRole || 'FRONT_OFFICE_ASSISTANT')
            : (normalizedRole === 'SALARIED_AGENT' ? 'SALARIED_PHLEBOTOMIST' : null),
        permissions: Array.isArray(permissions) ? permissions : (normalizedRole === 'STAFF' ? (resolved.permissions.length ? resolved.permissions : ['MANAGE_ORDERS', 'MANAGE_INVENTORY']) : [])
    });

    // Also update any other duplicate user rows sharing this email/phone so no stale role remains
    const emailLower = normalizeEmail(unified.email);
    const phone10 = normalizePhoneDigits(unified.phone);
    dbStore.users.forEach(u => {
        if (u.id !== unified.id && matchesIdentifier(u, emailLower, phone10, '')) {
            u.role = normalizedRole;
            u.roleAssignedByAdmin = true;
            u.organization = effectiveOrg;
            u.updatedAt = new Date().toISOString();
        }
    });

    // 2. Sync target domain collection non-destructively (so Staff/Agent/Partner tabs see them immediately)
    if (normalizedRole === 'STAFF') {
        const existingStaff = dbStore.staff.find(s => matchesIdentifier(s, emailLower, phone10, unified.id.toLowerCase()));
        if (existingStaff) {
            existingStaff.role = staffTitle || existingStaff.role || 'Front Office Assistant';
            existingStaff.roleCategory = staffSubRole || 'FRONT_OFFICE_ASSISTANT';
            existingStaff.branch = effectiveOrg;
            existingStaff.status = 'ON_DUTY';
            if (Array.isArray(permissions) && permissions.length) existingStaff.permissions = permissions;
            existingStaff.updatedAt = new Date().toISOString();
        } else {
            dbStore.staff.unshift({
                id: unified.id,
                name: unified.name,
                role: staffTitle || 'Front Office Assistant',
                roleCategory: staffSubRole || 'FRONT_OFFICE_ASSISTANT',
                department: 'Front Office & Operations Desk',
                phone: unified.phone || '',
                email: unified.email || '',
                password: unified.password || '',
                branch: effectiveOrg,
                shift: 'General Shift (09:00 AM - 05:00 PM)',
                status: 'ON_DUTY',
                tasksCompletedToday: 0,
                accuracyScore: '100%',
                permissions: unified.permissions,
                createdAt: new Date().toISOString()
            });
        }
    } else if (normalizedRole === 'FREELANCER_AGENT') {
        const existingFl = dbStore.freelancers.find(f => matchesIdentifier(f, emailLower, phone10, unified.id.toLowerCase()));
        if (existingFl) {
            existingFl.status = 'APPROVED';
            existingFl.updatedAt = new Date().toISOString();
        } else {
            dbStore.freelancers.unshift({
                id: unified.id,
                name: unified.name,
                email: unified.email,
                phone: unified.phone,
                password: unified.password || '',
                city: 'Tirupati',
                qualification: 'DMLT Certified Phlebotomist',
                experience: 'Verified by Admin',
                assignedZone: 'All Zones (Open Broadcast)',
                commission: 300,
                walletBalance: 0,
                status: 'APPROVED',
                rating: 5.0,
                completedOrders: 0,
                createdAt: new Date().toISOString()
            });
        }
    } else if (normalizedRole === 'SALARIED_AGENT') {
        const existingSal = dbStore.salariedAgents.find(a => matchesIdentifier(a, emailLower, phone10, unified.id.toLowerCase()));
        if (existingSal) {
            existingSal.status = 'ACTIVE';
            existingSal.role = 'SALARIED_AGENT';
            existingSal.updatedAt = new Date().toISOString();
        } else {
            dbStore.salariedAgents.unshift({
                id: unified.id,
                name: unified.name,
                email: unified.email,
                phone: unified.phone,
                password: unified.password || '',
                role: 'SALARIED_AGENT',
                area: 'Tirupati Urban',
                samplesToday: 0,
                maxDailyQuota: 15,
                status: 'ACTIVE',
                createdAt: new Date().toISOString()
            });
        }
    } else if (['DOCTOR', 'DIAGNOSTIC_LAB', 'SCAN_CENTER', 'PHARMACY'].includes(normalizedRole)) {
        const existingPart = dbStore.partnerQueue.find(p => matchesIdentifier(p, emailLower, phone10, unified.id.toLowerCase()));
        const categoryMap = {
            DOCTOR: 'DOCTORS_OPD',
            DIAGNOSTIC_LAB: 'DIAGNOSTIC_LABS',
            SCAN_CENTER: 'RADIOLOGY_MRI',
            PHARMACY: 'PHARMACY'
        };
        if (existingPart) {
            existingPart.status = 'APPROVED';
            existingPart.category = categoryMap[normalizedRole];
            existingPart.updatedAt = new Date().toISOString();
        } else {
            dbStore.partnerQueue.unshift({
                id: unified.id,
                name: unified.name,
                contactPerson: unified.name,
                email: unified.email,
                phone: unified.phone,
                category: categoryMap[normalizedRole],
                type: defaultOrgForRole(normalizedRole),
                city: 'Tirupati',
                status: 'APPROVED',
                assignedMargin: '20%',
                createdAt: new Date().toISOString()
            });
        }
    } else if (normalizedRole === 'REFERRAL_PARTNER') {
        const existingRp = dbStore.referralPartners.find(rp => matchesIdentifier(rp, emailLower, phone10, unified.id.toLowerCase()));
        if (existingRp) {
            existingRp.status = 'APPROVED';
            existingRp.updatedAt = new Date().toISOString();
        } else {
            const codeBase = (unified.name || 'PARTNER').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'MED';
            dbStore.referralPartners.unshift({
                id: unified.id,
                referralCode: `RP-${codeBase}-${Math.floor(100 + Math.random() * 900)}`,
                name: unified.name,
                email: unified.email,
                phone: unified.phone,
                profession: 'Healthcare Professional',
                qualification: '',
                registrationNo: '',
                organization: effectiveOrg,
                city: 'Tirupati',
                status: 'APPROVED',
                commercialTerms: {
                    commissionMode: 'PERCENTAGE',
                    commissionValue: 20,
                    allowPriceMarkup: true,
                    markupPartnerSharePercent: 100,
                    markupCapMode: 'MRP',
                    markupCapValue: 0,
                    minPayoutAmount: 500
                },
                payoutDetails: {
                    method: 'UPI',
                    upiId: '',
                    accountHolderName: unified.name,
                    bankName: '',
                    accountNumber: '',
                    ifscCode: ''
                },
                wallet: {
                    pendingBalance: 0,
                    availableBalance: 0,
                    lockedForPayout: 0,
                    totalEarned: 0,
                    totalWithdrawn: 0,
                    totalSpentOnOrders: 0
                },
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            });
        }
    }

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'ALL_USERS_DIRECTORY',
        action: 'CHANGE_USER_ROLE',
        entityCode: unified.id,
        details: `Changed role for ${unified.name} (${unified.email || unified.phone}) from ${oldRole} to ${normalizedRole}`
    });

    saveDbStore();
    return {
        success: true,
        user: unified,
        previousRole: oldRole,
        newRole: normalizedRole
    };
}

/**
 * Admin Action: Set or update a user's password (links password auth onto Google/Apple accounts).
 */
function setUserPassword({ targetId, email, phone, newPassword, actor = 'Super Admin' }) {
    ensureCollections();
    if (!newPassword || String(newPassword).trim().length < 6) {
        return { error: 'Password must be at least 6 characters long.', status: 400 };
    }

    const cleanPassword = String(newPassword).trim();
    const resolved = resolveUnifiedUser({ id: targetId, email, phone });
    if (!resolved) {
        return { error: 'User not found in directory.', status: 404 };
    }

    const unified = upsertUnifiedUser({
        id: resolved.id,
        name: resolved.name,
        email: resolved.email,
        phone: resolved.phone,
        password: cleanPassword,
        role: resolved.role,
        organization: resolved.organization,
        picture: resolved.picture,
        googleId: resolved.googleId,
        appleUserId: resolved.appleUserId,
        provider: 'password',
        status: resolved.status
    });

    // Keep synced password in matching domain records so legacy lookups also match
    const emailLower = normalizeEmail(unified.email);
    const phone10 = normalizePhoneDigits(unified.phone);
    ['users', 'staff', 'freelancers', 'salariedAgents'].forEach(col => {
        (dbStore[col] || []).forEach(r => {
            if (matchesIdentifier(r, emailLower, phone10, unified.id.toLowerCase())) {
                r.password = cleanPassword;
                r.passwordUpdatedAt = new Date().toISOString();
            }
        });
    });

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'ALL_USERS_DIRECTORY',
        action: 'SET_USER_PASSWORD',
        entityCode: unified.id,
        details: `Password set/linked for ${unified.name} (${unified.email || unified.phone})`
    });

    saveDbStore();
    return { success: true, user: unified };
}

/**
 * Admin Action: Suspend or Activate a user across collections.
 */
function updateUserStatus({ targetId, email, phone, status, actor = 'Super Admin' }) {
    ensureCollections();
    const cleanStatus = String(status || 'Active').trim();
    const resolved = resolveUnifiedUser({ id: targetId, email, phone });
    if (!resolved) {
        return { error: 'User not found in directory.', status: 404 };
    }

    const unified = upsertUnifiedUser({
        id: resolved.id,
        name: resolved.name,
        email: resolved.email,
        phone: resolved.phone,
        password: resolved.password,
        role: resolved.role,
        organization: resolved.organization,
        status: cleanStatus
    });

    const emailLower = normalizeEmail(unified.email);
    const phone10 = normalizePhoneDigits(unified.phone);
    ['users', 'staff', 'freelancers', 'salariedAgents', 'partnerQueue'].forEach(col => {
        (dbStore[col] || []).forEach(r => {
            if (matchesIdentifier(r, emailLower, phone10, unified.id.toLowerCase())) {
                r.status = cleanStatus;
                r.updatedAt = new Date().toISOString();
            }
        });
    });

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'ALL_USERS_DIRECTORY',
        action: 'UPDATE_USER_STATUS',
        entityCode: unified.id,
        details: `Updated status for ${unified.name} (${unified.email || unified.phone}) to ${cleanStatus}`
    });

    saveDbStore();
    return { success: true, user: unified };
}

/**
 * Safely merges duplicate entries inside dbStore.users / dbStore.customers / dbStore.staff / dbStore.freelancers
 * keyed by normalized email (or 10-digit phone if no email). Preserves highest-privilege role and combines fields.
 */
function mergeDuplicateAccounts({ actor = 'Super Admin' } = {}) {
    ensureCollections();
    let mergedUsersRemoved = 0;
    let mergedCustomersRemoved = 0;
    let mergedStaffRemoved = 0;
    let mergedFreelancersRemoved = 0;

    function dedupeArray(arr, isUsers = false) {
        const kept = [];
        const byEmail = new Map();
        const byPhone = new Map();
        let removed = 0;

        for (const item of arr) {
            if (!item) continue;
            const em = normalizeEmail(item.email);
            const ph = normalizePhoneDigits(item.phone);

            let target = (em && byEmail.get(em)) || (ph && ph.length === 10 && byPhone.get(ph)) || null;
            if (!target) {
                kept.push(item);
                if (em) byEmail.set(em, item);
                if (ph && ph.length === 10) byPhone.set(ph, item);
            } else {
                removed++;
                // Non-destructive merge into target
                if (!target.name || target.name === 'Google User') target.name = item.name || target.name;
                if (!target.email && em) target.email = em;
                if (!target.phone && item.phone) target.phone = item.phone;
                if (!target.password && item.password) target.password = item.password;
                if (!target.picture && (item.picture || item.avatarUrl)) {
                    target.picture = item.picture || item.avatarUrl;
                    target.avatarUrl = target.picture;
                }
                if (!target.googleId && item.googleId) target.googleId = item.googleId;
                if (!target.appleUserId && item.appleUserId) target.appleUserId = item.appleUserId;

                const providers = uniqueStrings([
                    ...(Array.isArray(target.authProviders) ? target.authProviders : []),
                    ...(Array.isArray(item.authProviders) ? item.authProviders : []),
                    target.authProvider,
                    item.authProvider,
                    target.password ? 'password' : null,
                    target.googleId ? 'google' : null,
                    target.appleUserId ? 'apple' : null
                ]);
                target.authProviders = providers;

                if (isUsers) {
                    const tRole = normalizeRole(target.role);
                    const iRole = normalizeRole(item.role);
                    if (!target.roleAssignedByAdmin && ((ROLE_PRIORITY[iRole] || 0) > (ROLE_PRIORITY[tRole] || 0) || item.roleAssignedByAdmin)) {
                        target.role = iRole;
                        target.roleAssignedByAdmin = Boolean(item.roleAssignedByAdmin);
                        if (item.organization) target.organization = item.organization;
                    }
                }

                // Merge customer orderHistory / familyMembers / locations if present
                if (Array.isArray(item.orderHistory) && item.orderHistory.length) {
                    target.orderHistory = [...(target.orderHistory || []), ...item.orderHistory];
                }
                if (Array.isArray(item.familyMembers) && item.familyMembers.length && (!target.familyMembers || target.familyMembers.length === 0)) {
                    target.familyMembers = item.familyMembers;
                }

                target.updatedAt = new Date().toISOString();
                if (em && !byEmail.has(em)) byEmail.set(em, target);
                if (ph && ph.length === 10 && !byPhone.has(ph)) byPhone.set(ph, target);
            }
        }
        return { kept, removed };
    }

    const uRes = dedupeArray(dbStore.users, true);
    dbStore.users = uRes.kept;
    mergedUsersRemoved = uRes.removed;

    const cRes = dedupeArray(dbStore.customers, false);
    dbStore.customers = cRes.kept;
    mergedCustomersRemoved = cRes.removed;

    const sRes = dedupeArray(dbStore.staff, false);
    dbStore.staff = sRes.kept;
    mergedStaffRemoved = sRes.removed;

    const fRes = dedupeArray(dbStore.freelancers, false);
    dbStore.freelancers = fRes.kept;
    mergedFreelancersRemoved = fRes.removed;

    // Also ensure every unique directory user has a unified dbStore.users record
    const dir = buildAllUsersDirectory();
    let backfilled = 0;
    dir.users.forEach(u => {
        const existsInUsers = dbStore.users.some(x =>
            (u.email && normalizeEmail(x.email) === u.email) ||
            (u.phone && normalizePhoneDigits(u.phone).length === 10 && normalizePhoneDigits(x.phone) === normalizePhoneDigits(u.phone)) ||
            x.id === u.id
        );
        if (!existsInUsers) {
            upsertUnifiedUser({
                id: u.id,
                name: u.name,
                email: u.email,
                phone: u.phone,
                role: u.role,
                organization: u.organization,
                picture: u.picture,
                provider: u.authProviders[0] || 'google',
                status: u.status
            });
            backfilled++;
        }
    });

    const totalMerged = mergedUsersRemoved + mergedCustomersRemoved + mergedStaffRemoved + mergedFreelancersRemoved;

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'ALL_USERS_DIRECTORY',
        action: 'MERGE_DUPLICATES',
        entityCode: 'BULK_MERGE',
        details: `Merged ${totalMerged} duplicate records (users: ${mergedUsersRemoved}, customers: ${mergedCustomersRemoved}, staff: ${mergedStaffRemoved}, freelancers: ${mergedFreelancersRemoved}) and unified ${backfilled} profiles.`
    });

    saveDbStore();
    return {
        success: true,
        totalMerged,
        backfilled,
        breakdown: {
            users: mergedUsersRemoved,
            customers: mergedCustomersRemoved,
            staff: mergedStaffRemoved,
            freelancers: mergedFreelancersRemoved
        }
    };
}

module.exports = {
    VALID_ROLES,
    normalizeEmail,
    normalizePhoneDigits,
    normalizeRole,
    defaultOrgForRole,
    findAcrossAllCollections,
    findDuplicateAccount,
    resolveUnifiedUser,
    upsertUnifiedUser,
    buildAllUsersDirectory,
    assignUserRole,
    setUserPassword,
    updateUserStatus,
    mergeDuplicateAccounts
};
