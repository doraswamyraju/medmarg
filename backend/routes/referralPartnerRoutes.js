const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { dbStore, saveDbStore } = require('../models/dataStore');
const { catalogState } = require('../models/catalogStore');
const auditStore = require('../models/auditStore');
const {
    normalizeEmail,
    normalizePhoneDigits,
    findDuplicateAccount,
    resolveUnifiedUser,
    upsertUnifiedUser
} = require('../services/userDirectoryService');

function ensurePartnerStores() {
    if (!dbStore.referralPartners) dbStore.referralPartners = [];
    if (!dbStore.partnerLedger) dbStore.partnerLedger = [];
    if (!dbStore.partnerPayouts) dbStore.partnerPayouts = [];
    if (!dbStore.orders) dbStore.orders = [];
    if (!dbStore.customers) dbStore.customers = [];
    if (!dbStore.users) dbStore.users = [];
}

function defaultCommercialTerms() {
    return {
        commissionMode: 'PERCENTAGE',       // 'PERCENTAGE' | 'FIXED_PER_ORDER'
        commissionValue: 20,                // e.g. 20% of MedMarg Base Price OR ₹200 fixed
        allowPriceMarkup: true,             // Admin case-by-case toggle
        markupPartnerSharePercent: 100,     // Partner's share of extra markup above base price (0-100%)
        markupCapMode: 'MRP',               // 'MRP' | 'MAX_PERCENT' | 'MAX_AMOUNT' | 'UNLIMITED'
        markupCapValue: 30,                 // Used when MAX_PERCENT (e.g. +30%) or MAX_AMOUNT (e.g. +₹500)
        minPayoutAmount: 500
    };
}

function defaultWallet() {
    return {
        pendingBalance: 0,
        availableBalance: 0,
        lockedForPayout: 0,
        totalEarned: 0,
        totalWithdrawn: 0,
        totalSpentOnOrders: 0
    };
}

const VALID_ACCESS_MODES = ['FULL_PORTAL_ACCESS', 'TRACKING_LINK_ONLY', 'PARTNER_ONLY'];
const VALID_PICKUP_TYPES = ['HOME_PICKUP', 'HOSPITAL_PICKUP', 'CLINIC_PICKUP'];

function normalizeAccessMode(mode) {
    const m = String(mode || 'FULL_PORTAL_ACCESS').trim().toUpperCase();
    return VALID_ACCESS_MODES.includes(m) ? m : 'FULL_PORTAL_ACCESS';
}

function normalizePickupType(type) {
    const t = String(type || 'HOME_PICKUP').trim().toUpperCase();
    return VALID_PICKUP_TYPES.includes(t) ? t : 'HOME_PICKUP';
}

function parseCoordsFromMapLink(mapLink) {
    if (!mapLink || typeof mapLink !== 'string') return { lat: null, lng: null };
    // Match @lat,lng or q=lat,lng or ll=lat,lng
    const m = mapLink.match(/(?:@|[?&](?:q|ll)=)(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
    if (m) {
        const lat = parseFloat(m[1]);
        const lng = parseFloat(m[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    return { lat: null, lng: null };
}

function ensurePartnerShape(p) {
    if (!p.commercialTerms) p.commercialTerms = defaultCommercialTerms();
    else p.commercialTerms = { ...defaultCommercialTerms(), ...p.commercialTerms };
    if (!p.wallet) p.wallet = defaultWallet();
    else p.wallet = { ...defaultWallet(), ...p.wallet };
    if (!Array.isArray(p.savedLocations)) p.savedLocations = [];
    if (!p.payoutDetails) {
        p.payoutDetails = {
            method: 'UPI',
            upiId: '',
            accountHolderName: p.name || '',
            bankName: '',
            accountNumber: '',
            ifscCode: ''
        };
    }
    if (!p.referralCode) {
        const codeBase = (p.name || 'PARTNER').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'MED';
        p.referralCode = `RP-${codeBase}-${Math.floor(100 + Math.random() * 900)}`;
    }
    return p;
}

function findPartner({ partnerId, email, phone, referralCode }) {
    ensurePartnerStores();
    const em = normalizeEmail(email);
    const ph = normalizePhoneDigits(phone);
    const idLower = partnerId ? String(partnerId).trim().toLowerCase() : '';
    const refLower = referralCode ? String(referralCode).trim().toLowerCase() : '';

    const found = dbStore.referralPartners.find(p =>
        (idLower && String(p.id || '').toLowerCase() === idLower) ||
        (refLower && String(p.referralCode || '').toLowerCase() === refLower) ||
        (em && normalizeEmail(p.email) === em) ||
        (ph && ph.length === 10 && normalizePhoneDigits(p.phone) === ph)
    );
    return found ? ensurePartnerShape(found) : null;
}

function computeMaxAllowedPrice(basePrice, mrp, terms) {
    const base = Math.max(0, Number(basePrice) || 0);
    const itemMrp = Math.max(base, Number(mrp) || base);
    if (!terms || !terms.allowPriceMarkup) return base;

    switch (terms.markupCapMode) {
        case 'MRP':
            return itemMrp;
        case 'MAX_PERCENT':
            return Math.round(base * (1 + (Math.max(0, Number(terms.markupCapValue) || 0) / 100)));
        case 'MAX_AMOUNT':
            return Math.round(base + Math.max(0, Number(terms.markupCapValue) || 0));
        case 'UNLIMITED':
            return Math.max(itemMrp * 5, base + 50000);
        default:
            return itemMrp;
    }
}

function calculateOrderFinancials(lineItems, terms) {
    const cleanTerms = { ...defaultCommercialTerms(), ...(terms || {}) };
    let baseTotal = 0;
    let mrpTotal = 0;
    let patientTotal = 0;
    const validatedItems = [];

    for (const item of lineItems) {
        const basePrice = Math.max(0, Number(item.basePrice ?? item.price) || 0);
        const mrp = Math.max(basePrice, Number(item.mrp) || basePrice);
        const maxAllowed = computeMaxAllowedPrice(basePrice, mrp, cleanTerms);

        let quotedPrice = item.patientPrice !== undefined && item.patientPrice !== ''
            ? Number(item.patientPrice)
            : basePrice;

        if (!Number.isFinite(quotedPrice) || quotedPrice < basePrice) {
            quotedPrice = basePrice;
        }
        if (!cleanTerms.allowPriceMarkup) {
            quotedPrice = basePrice;
        } else if (quotedPrice > maxAllowed) {
            return {
                error: `Quoted price (₹${quotedPrice}) for "${item.name}" exceeds your approved cap of ₹${maxAllowed}.`
            };
        }

        quotedPrice = Math.round(quotedPrice);
        baseTotal += basePrice;
        mrpTotal += mrp;
        patientTotal += quotedPrice;

        validatedItems.push({
            id: item.id || item.code || `ITM-${Date.now()}`,
            code: item.code || '',
            name: item.name,
            itemType: item.itemType || 'TEST',
            sampleType: item.sampleType || 'SERUM',
            fasting: item.fasting || 'NO',
            mrp,
            basePrice,
            patientPrice: quotedPrice,
            markup: Math.max(0, quotedPrice - basePrice)
        });
    }

    const extraMarkup = Math.max(0, patientTotal - baseTotal);
    const baseShare = cleanTerms.commissionMode === 'FIXED_PER_ORDER'
        ? Math.min(baseTotal, Math.round(Math.max(0, Number(cleanTerms.commissionValue) || 0)))
        : Math.round(baseTotal * (Math.max(0, Number(cleanTerms.commissionValue) || 0) / 100));

    const markupSplitPct = Math.min(100, Math.max(0, Number(cleanTerms.markupPartnerSharePercent) ?? 100));
    const partnerMarkupShare = Math.round(extraMarkup * (markupSplitPct / 100));
    const medmargMarkupShare = extraMarkup - partnerMarkupShare;

    const partnerEarning = baseShare + partnerMarkupShare;
    const medmargNetCost = Math.max(0, patientTotal - partnerEarning);

    return {
        validatedItems,
        baseTotal,
        mrpTotal,
        patientTotal,
        extraMarkup,
        baseShare,
        partnerMarkupShare,
        medmargMarkupShare,
        partnerEarning,
        medmargNetCost
    };
}

function recordLedgerEntry({ partnerId, partnerName, type, amount, orderId = '', payoutId = '', note = '', balanceAfter = 0 }) {
    ensurePartnerStores();
    const entry = {
        id: `LED-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        partnerId,
        partnerName,
        type, // CREDIT_PENDING | CREDIT_AVAILABLE | WALLET_ORDER_DEBIT | WALLET_ORDER_REFUND | PAYOUT_REQUEST | PAYOUT_PAID | PAYOUT_REFUND | REVERSAL
        amount: Math.round(Number(amount) || 0),
        orderId,
        payoutId,
        note,
        balanceAfter: Math.round(Number(balanceAfter) || 0),
        createdAt: new Date().toISOString()
    };
    dbStore.partnerLedger.unshift(entry);
    return entry;
}

/**
 * Unlocks pending commission when a referred order is collected/completed, or reverses/refunds on cancellation.
 * Exported so adminRoutes.js can trigger it automatically when order status changes.
 */
function syncPartnerCommissionForOrder(order, actor = 'System') {
    if (!order || !order.referredByPartnerId) return { skipped: true };
    const partner = findPartner({ partnerId: order.referredByPartnerId });
    if (!partner) return { skipped: true };

    const statusUpper = String(order.status || '').toUpperCase();
    const earning = Math.round(Number(order.partnerEarning) || 0);
    const netCost = Math.round(Number(order.medmargNetCost) || 0);

    // 1. Order Collected / Completed / Report Ready -> Unlock pending earnings into available wallet
    if (['COLLECTED', 'SAMPLE_COLLECTED', 'PROCESSING', 'COMPLETED', 'REPORT_READY', 'DELIVERED'].includes(statusUpper)) {
        if (order.commissionStatus === 'PENDING_COLLECTION' && earning > 0) {
            partner.wallet.pendingBalance = Math.max(0, Math.round((partner.wallet.pendingBalance || 0) - earning));
            partner.wallet.availableBalance = Math.round((partner.wallet.availableBalance || 0) + earning);
            partner.wallet.totalEarned = Math.round((partner.wallet.totalEarned || 0) + earning);
            order.commissionStatus = 'CREDITED';
            order.commissionSettledAt = new Date().toISOString();

            recordLedgerEntry({
                partnerId: partner.id,
                partnerName: partner.name,
                type: 'CREDIT_AVAILABLE',
                amount: earning,
                orderId: order.id,
                note: `Commission unlocked for order ${order.id} (${order.patientName}) — Base Share ₹${order.partnerBaseShare || 0} + Markup Share ₹${order.partnerMarkupShare || 0}`,
                balanceAfter: partner.wallet.availableBalance
            });

            auditStore.logAuditAction({
                user: actor,
                role: 'ADMIN',
                module: 'REFERRAL_PARTNER',
                action: 'COMMISSION_UNLOCKED',
                entityCode: order.id,
                details: `Unlocked ₹${earning} to ${partner.name} (${partner.id}) available wallet for order ${order.id}`
            });
            return { updated: true, action: 'UNLOCKED', amount: earning };
        }
    }

    // 2. Order Cancelled -> Reverse pending commission OR refund wallet debit
    if (statusUpper === 'CANCELLED') {
        if (order.commissionStatus === 'PENDING_COLLECTION' && earning > 0) {
            partner.wallet.pendingBalance = Math.max(0, Math.round((partner.wallet.pendingBalance || 0) - earning));
            order.commissionStatus = 'REVERSED';
            recordLedgerEntry({
                partnerId: partner.id,
                partnerName: partner.name,
                type: 'REVERSAL',
                amount: -earning,
                orderId: order.id,
                note: `Pending commission reversed due to cancellation of order ${order.id}`,
                balanceAfter: partner.wallet.availableBalance
            });
            return { updated: true, action: 'REVERSED', amount: earning };
        }
        if (order.paymentMode === 'PARTNER_WALLET' && order.commissionStatus === 'SETTLED_VIA_WALLET' && netCost > 0) {
            partner.wallet.availableBalance = Math.round((partner.wallet.availableBalance || 0) + netCost);
            partner.wallet.totalSpentOnOrders = Math.max(0, Math.round((partner.wallet.totalSpentOnOrders || 0) - netCost));
            order.commissionStatus = 'REFUNDED_TO_WALLET';
            recordLedgerEntry({
                partnerId: partner.id,
                partnerName: partner.name,
                type: 'WALLET_ORDER_REFUND',
                amount: netCost,
                orderId: order.id,
                note: `Refunded ₹${netCost} to partner wallet for cancelled order ${order.id}`,
                balanceAfter: partner.wallet.availableBalance
            });
            return { updated: true, action: 'REFUNDED', amount: netCost };
        }
    }

    return { skipped: true };
}

// =========================================================================
// 1. PUBLIC REFERRAL PARTNER REGISTRATION (Doctor / Nurse / Any Health Pro)
// =========================================================================
router.post('/register', (req, res) => {
    ensurePartnerStores();
    const {
        name,
        email,
        phone,
        password,
        profession = 'Healthcare Professional',
        qualification = '',
        registrationNo = '',
        organization = '',
        city = 'Tirupati',
        address = '',
        notes = ''
    } = req.body;

    if (!name || !String(name).trim() || (!email && !phone)) {
        return res.status(400).json({ success: false, error: 'Full Name and Email or 10-digit Mobile Number are required.' });
    }

    const emailLower = normalizeEmail(email);
    const phoneDigits = normalizePhoneDigits(phone);
    if (phone && phoneDigits.length < 10) {
        return res.status(400).json({ success: false, error: 'Please provide a valid 10-digit mobile number.' });
    }

    // Check if already a referral partner
    const existingRp = findPartner({ email: emailLower, phone });
    if (existingRp) {
        return res.status(409).json({
            success: false,
            error: `A Referral Partner registration already exists for ${existingRp.email || existingRp.phone} (Status: ${existingRp.status}). Please sign in or contact MedMarg Admin.`
        });
    }

    // Check if already exists in unified directory (allow upgrading an existing PATIENT cleanly)
    const existingAccount = resolveUnifiedUser({ email: emailLower, phone });
    if (existingAccount && existingAccount.role !== 'PATIENT') {
        return res.status(409).json({
            success: false,
            error: `An account with this email/phone already exists with role ${existingAccount.role}. Please contact MedMarg Admin to update your role in All Users & Roles.`
        });
    }

    const partnerId = existingAccount?.id || `RP-${Math.floor(1000 + Math.random() * 9000)}`;
    const codeBase = name.trim().replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'MED';
    const newPartner = ensurePartnerShape({
        id: partnerId,
        referralCode: `RP-${codeBase}-${Math.floor(100 + Math.random() * 900)}`,
        name: name.trim(),
        email: emailLower,
        phone: phone ? phone.trim() : (existingAccount?.phone || ''),
        profession: profession.trim() || 'Healthcare Professional',
        qualification: qualification.trim(),
        registrationNo: registrationNo.trim(),
        organization: organization.trim() || `${name.trim()} (${profession})`,
        city: city.trim() || 'Tirupati',
        address: address.trim(),
        notes: notes.trim(),
        status: 'PENDING_APPROVAL',
        commercialTerms: defaultCommercialTerms(),
        wallet: defaultWallet(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    });

    dbStore.referralPartners.unshift(newPartner);

    // Ensure unified user record exists so once Admin approves, both Google & Email/Password work seamlessly
    upsertUnifiedUser({
        id: partnerId,
        name: newPartner.name,
        email: newPartner.email,
        phone: newPartner.phone,
        password: (password && String(password).trim().length >= 6) ? String(password).trim() : (existingAccount?.password || ''),
        role: existingAccount ? existingAccount.role : 'PATIENT', // Stays non-partner until Admin negotiates & approves
        organization: newPartner.organization,
        provider: password ? 'password' : 'partner_signup',
        status: 'Active'
    });

    auditStore.logAuditAction({
        user: newPartner.name,
        role: 'REFERRAL_PARTNER',
        module: 'REFERRAL_PARTNER',
        action: 'PARTNER_REGISTERED',
        entityCode: newPartner.id,
        details: `New Referral Partner application: ${newPartner.name} (${newPartner.profession}) — ${newPartner.email || newPartner.phone}`
    });

    saveDbStore();

    return res.status(201).json({
        success: true,
        message: 'Referral Partner application submitted! MedMarg Admin will review, finalize your agreed profit-sharing terms, and activate your Referral Partner Dashboard.',
        partner: newPartner
    });
});

// =========================================================================
// 2. ADMIN ENDPOINTS: LIST, CREATE, NEGOTIATE TERMS/APPROVE, PAYOUTS
// =========================================================================
router.get('/admin/list', (req, res) => {
    ensurePartnerStores();
    const partners = dbStore.referralPartners.map(p => {
        const shaped = ensurePartnerShape(p);
        const partnerOrders = dbStore.orders.filter(o => o.referredByPartnerId === shaped.id);
        const onboardedPatients = dbStore.customers.filter(c => c.referredByPartnerId === shaped.id);
        return {
            ...shaped,
            stats: {
                totalOrders: partnerOrders.length,
                completedOrders: partnerOrders.filter(o => o.commissionStatus === 'CREDITED' || o.commissionStatus === 'SETTLED_VIA_WALLET').length,
                onboardedPatients: onboardedPatients.length,
                totalOrderVolume: partnerOrders.reduce((sum, o) => sum + (Number(o.totalAmount || o.amount) || 0), 0)
            }
        };
    });

    const referredOrders = dbStore.orders.filter(o => Boolean(o.referredByPartnerId));
    const payouts = dbStore.partnerPayouts || [];

    res.json({
        success: true,
        partners,
        referredOrders,
        payouts,
        summary: {
            totalPartners: partners.length,
            approvedPartners: partners.filter(p => p.status === 'APPROVED').length,
            pendingApprovals: partners.filter(p => p.status === 'PENDING_APPROVAL').length,
            pendingPayoutsCount: payouts.filter(p => p.status === 'PENDING').length,
            pendingPayoutsAmount: payouts.filter(p => p.status === 'PENDING').reduce((s, p) => s + (Number(p.amount) || 0), 0),
            totalWalletLiability: partners.reduce((s, p) => s + (Number(p.wallet?.availableBalance) || 0), 0)
        }
    });
});

router.post('/admin/create', (req, res) => {
    ensurePartnerStores();
    const {
        name,
        email,
        phone,
        password,
        profession = 'Doctor / Healthcare Professional',
        qualification = '',
        registrationNo = '',
        organization = '',
        city = 'Tirupati',
        commercialTerms = {},
        actor = 'Super Admin'
    } = req.body;

    if (!name || (!email && !phone)) {
        return res.status(400).json({ success: false, error: 'Partner Name and Email or Mobile Number are required.' });
    }

    const emailLower = normalizeEmail(email);
    const existingRp = findPartner({ email: emailLower, phone });
    if (existingRp) {
        return res.status(409).json({
            success: false,
            error: `Referral Partner already exists for ${existingRp.email || existingRp.phone}. Edit their terms in the list below.`
        });
    }

    const existingDup = findDuplicateAccount({ email: emailLower, phone });
    if (existingDup && existingDup.role !== 'PATIENT') {
        return res.status(409).json({
            success: false,
            error: `This email/phone already belongs to a ${existingDup.role} account (${existingDup.record.name}). Change their role in "All Users & Roles" instead.`
        });
    }

    const partnerId = existingDup?.record?.id || `RP-${Math.floor(1000 + Math.random() * 9000)}`;
    const codeBase = name.trim().replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'MED';

    const partner = ensurePartnerShape({
        id: partnerId,
        referralCode: `RP-${codeBase}-${Math.floor(100 + Math.random() * 900)}`,
        name: name.trim(),
        email: emailLower,
        phone: phone ? phone.trim() : '',
        profession: profession.trim(),
        qualification: qualification.trim(),
        registrationNo: registrationNo.trim(),
        organization: organization.trim() || `${name.trim()} (${profession})`,
        city: city.trim() || 'Tirupati',
        status: 'APPROVED',
        commercialTerms: { ...defaultCommercialTerms(), ...commercialTerms },
        wallet: defaultWallet(),
        approvedBy: actor,
        approvedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    });

    dbStore.referralPartners.unshift(partner);

    upsertUnifiedUser({
        id: partner.id,
        name: partner.name,
        email: partner.email,
        phone: partner.phone,
        password: (password && String(password).trim().length >= 6) ? String(password).trim() : (existingDup?.record?.password || 'Partner@123'),
        role: 'REFERRAL_PARTNER',
        roleAssignedByAdmin: true,
        organization: partner.organization,
        provider: 'password',
        status: 'Active'
    });

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'REFERRAL_PARTNER',
        action: 'PARTNER_CREATED_BY_ADMIN',
        entityCode: partner.id,
        details: `Created approved Referral Partner ${partner.name} (${partner.profession}) — ${partner.commercialTerms.commissionMode}: ${partner.commercialTerms.commissionValue}`
    });

    saveDbStore();
    return res.status(201).json({ success: true, partner, message: 'Referral Partner created & activated.' });
});

router.put('/admin/:partnerId/terms', (req, res) => {
    ensurePartnerStores();
    const { partnerId } = req.params;
    const {
        status,
        commissionMode,
        commissionValue,
        allowPriceMarkup,
        markupPartnerSharePercent,
        markupCapMode,
        markupCapValue,
        minPayoutAmount,
        profession,
        qualification,
        registrationNo,
        organization,
        notes,
        actor = 'Super Admin'
    } = req.body;

    const partner = findPartner({ partnerId });
    if (!partner) {
        return res.status(404).json({ success: false, error: 'Referral Partner not found.' });
    }

    if (profession !== undefined) partner.profession = String(profession).trim();
    if (qualification !== undefined) partner.qualification = String(qualification).trim();
    if (registrationNo !== undefined) partner.registrationNo = String(registrationNo).trim();
    if (organization !== undefined) partner.organization = String(organization).trim();
    if (notes !== undefined) partner.notes = String(notes).trim();

    partner.commercialTerms = {
        ...partner.commercialTerms,
        ...(commissionMode ? { commissionMode } : {}),
        ...(commissionValue !== undefined ? { commissionValue: Math.max(0, Number(commissionValue) || 0) } : {}),
        ...(allowPriceMarkup !== undefined ? { allowPriceMarkup: Boolean(allowPriceMarkup) } : {}),
        ...(markupPartnerSharePercent !== undefined ? { markupPartnerSharePercent: Math.min(100, Math.max(0, Number(markupPartnerSharePercent) || 0)) } : {}),
        ...(markupCapMode ? { markupCapMode } : {}),
        ...(markupCapValue !== undefined ? { markupCapValue: Math.max(0, Number(markupCapValue) || 0) } : {}),
        ...(minPayoutAmount !== undefined ? { minPayoutAmount: Math.max(0, Number(minPayoutAmount) || 0) } : {})
    };

    const prevStatus = partner.status;
    if (status) {
        partner.status = status;
        if (status === 'APPROVED') {
            partner.approvedBy = actor;
            partner.approvedAt = partner.approvedAt || new Date().toISOString();
            // Activate unified user as REFERRAL_PARTNER so Google & Email/Password both route to ReferralPartnerDashboard!
            upsertUnifiedUser({
                id: partner.id,
                name: partner.name,
                email: partner.email,
                phone: partner.phone,
                role: 'REFERRAL_PARTNER',
                roleAssignedByAdmin: true,
                organization: partner.organization || `Referral Partner (${partner.profession})`,
                status: 'Active'
            });
        } else if (status === 'SUSPENDED') {
            upsertUnifiedUser({
                id: partner.id,
                name: partner.name,
                email: partner.email,
                phone: partner.phone,
                role: 'REFERRAL_PARTNER',
                status: 'SUSPENDED'
            });
        }
    }

    partner.updatedAt = new Date().toISOString();

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'REFERRAL_PARTNER',
        action: 'UPDATE_COMMERCIAL_TERMS',
        entityCode: partner.id,
        details: `Updated terms for ${partner.name} (${prevStatus} → ${partner.status}): ${partner.commercialTerms.commissionMode} ${partner.commercialTerms.commissionValue}, Markup=${partner.commercialTerms.allowPriceMarkup ? `ON (${partner.commercialTerms.markupPartnerSharePercent}% partner split, Cap=${partner.commercialTerms.markupCapMode})` : 'OFF'}`
    });

    saveDbStore();
    return res.json({
        success: true,
        partner,
        message: `Commercial terms saved for ${partner.name} (${partner.status}).`
    });
});

router.get('/admin/payouts', (req, res) => {
    ensurePartnerStores();
    res.json({ success: true, payouts: dbStore.partnerPayouts || [] });
});

router.post('/admin/payouts/:payoutId/process', (req, res) => {
    ensurePartnerStores();
    const { payoutId } = req.params;
    const { action, utrNumber = '', remarks = '', actor = 'Super Admin' } = req.body;

    const payout = dbStore.partnerPayouts.find(p => p.id === payoutId);
    if (!payout) return res.status(404).json({ success: false, error: 'Payout request not found.' });
    if (payout.status !== 'PENDING') {
        return res.status(400).json({ success: false, error: `Payout request is already ${payout.status}.` });
    }

    const partner = findPartner({ partnerId: payout.partnerId });
    if (!partner) return res.status(404).json({ success: false, error: 'Associated referral partner not found.' });

    const amt = Math.round(Number(payout.amount) || 0);

    if (action === 'APPROVE_PAID') {
        payout.status = 'PAID';
        payout.utrNumber = String(utrNumber).trim() || `UTR${Date.now().toString().slice(-8)}`;
        payout.remarks = String(remarks).trim();
        payout.processedBy = actor;
        payout.processedAt = new Date().toISOString();

        partner.wallet.lockedForPayout = Math.max(0, Math.round((partner.wallet.lockedForPayout || 0) - amt));
        partner.wallet.totalWithdrawn = Math.round((partner.wallet.totalWithdrawn || 0) + amt);

        recordLedgerEntry({
            partnerId: partner.id,
            partnerName: partner.name,
            type: 'PAYOUT_PAID',
            amount: -amt,
            payoutId: payout.id,
            note: `Payout settled via ${payout.method} (Ref: ${payout.utrNumber})`,
            balanceAfter: partner.wallet.availableBalance
        });
    } else if (action === 'REJECT') {
        payout.status = 'REJECTED';
        payout.remarks = String(remarks).trim() || 'Rejected by Admin';
        payout.processedBy = actor;
        payout.processedAt = new Date().toISOString();

        partner.wallet.lockedForPayout = Math.max(0, Math.round((partner.wallet.lockedForPayout || 0) - amt));
        partner.wallet.availableBalance = Math.round((partner.wallet.availableBalance || 0) + amt);

        recordLedgerEntry({
            partnerId: partner.id,
            partnerName: partner.name,
            type: 'PAYOUT_REFUND',
            amount: amt,
            payoutId: payout.id,
            note: `Payout request ${payout.id} rejected & refunded to wallet (${payout.remarks})`,
            balanceAfter: partner.wallet.availableBalance
        });
    } else {
        return res.status(400).json({ success: false, error: 'Action must be APPROVE_PAID or REJECT.' });
    }

    auditStore.logAuditAction({
        user: actor,
        role: 'ADMIN',
        module: 'REFERRAL_PARTNER',
        action: `PAYOUT_${payout.status}`,
        entityCode: payout.id,
        details: `${payout.status} payout of ₹${amt} for ${partner.name} (${payout.utrNumber || payout.remarks})`
    });

    saveDbStore();
    return res.json({ success: true, payout, wallet: partner.wallet, message: `Payout marked ${payout.status}.` });
});

router.post('/admin/orders/:orderId/settle', (req, res) => {
    ensurePartnerStores();
    const { orderId } = req.params;
    const { actor = 'Super Admin' } = req.body || {};
    const order = dbStore.orders.find(o => o.id === orderId);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found.' });
    if (!order.referredByPartnerId) return res.status(400).json({ success: false, error: 'Not a referral partner order.' });

    // Force status check for manual admin unlock
    const originalStatus = order.status;
    if (!['COLLECTED', 'COMPLETED', 'REPORT_READY', 'CANCELLED'].includes(String(order.status || '').toUpperCase())) {
        order.status = 'COLLECTED';
    }
    const result = syncPartnerCommissionForOrder(order, actor);
    if (result.skipped) {
        order.status = originalStatus;
        return res.status(400).json({ success: false, error: `Order commission is already ${order.commissionStatus || 'settled'}.` });
    }
    saveDbStore();
    return res.json({ success: true, order, result, message: `Commission ₹${result.amount} unlocked to partner's available wallet.` });
});

// =========================================================================
// 3. PARTNER CONSOLE ENDPOINTS (PROFILE, CATALOG, PATIENTS, ORDERS, WALLET)
// =========================================================================
router.get('/profile', (req, res) => {
    const { partnerId, email, phone } = req.query;
    let partner = findPartner({ partnerId, email, phone });

    // Auto-provision partner record if user has REFERRAL_PARTNER role in unified directory
    if (!partner && (partnerId || email || phone)) {
        const unified = resolveUnifiedUser({ id: partnerId, email, phone });
        if (unified && unified.role === 'REFERRAL_PARTNER') {
            const codeBase = (unified.name || 'PARTNER').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'MED';
            partner = ensurePartnerShape({
                id: unified.id,
                referralCode: `RP-${codeBase}-${Math.floor(100 + Math.random() * 900)}`,
                name: unified.name,
                email: unified.email,
                phone: unified.phone,
                profession: 'Healthcare Professional',
                organization: unified.organization || 'MedMarg Referral Partner',
                city: 'Tirupati',
                status: 'APPROVED',
                commercialTerms: defaultCommercialTerms(),
                wallet: defaultWallet(),
                createdAt: new Date().toISOString()
            });
            dbStore.referralPartners.unshift(partner);
            saveDbStore();
        }
    }

    if (!partner) {
        return res.status(404).json({ success: false, error: 'Referral Partner profile not found.' });
    }

    const partnerOrders = (dbStore.orders || []).filter(o => o.referredByPartnerId === partner.id);
    const partnerPatients = (dbStore.customers || []).filter(c => c.referredByPartnerId === partner.id);
    const partnerPayouts = (dbStore.partnerPayouts || []).filter(p => p.partnerId === partner.id);

    res.json({
        success: true,
        partner,
        stats: {
            totalOrders: partnerOrders.length,
            activeOrders: partnerOrders.filter(o => !['COMPLETED', 'REPORT_READY', 'CANCELLED'].includes(String(o.status || '').toUpperCase())).length,
            completedOrders: partnerOrders.filter(o => ['COLLECTED', 'COMPLETED', 'REPORT_READY'].includes(String(o.status || '').toUpperCase())).length,
            onboardedPatients: partnerPatients.length,
            pendingPayoutRequests: partnerPayouts.filter(p => p.status === 'PENDING').length
        }
    });
});

router.put('/payout-details', (req, res) => {
    const { partnerId, email, phone, method, upiId, accountHolderName, bankName, accountNumber, ifscCode } = req.body;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    partner.payoutDetails = {
        method: method || partner.payoutDetails.method || 'UPI',
        upiId: upiId !== undefined ? String(upiId).trim() : partner.payoutDetails.upiId,
        accountHolderName: accountHolderName !== undefined ? String(accountHolderName).trim() : partner.payoutDetails.accountHolderName,
        bankName: bankName !== undefined ? String(bankName).trim() : partner.payoutDetails.bankName,
        accountNumber: accountNumber !== undefined ? String(accountNumber).trim() : partner.payoutDetails.accountNumber,
        ifscCode: ifscCode !== undefined ? String(ifscCode).trim().toUpperCase() : partner.payoutDetails.ifscCode
    };
    partner.updatedAt = new Date().toISOString();
    saveDbStore();

    res.json({ success: true, payoutDetails: partner.payoutDetails, message: 'Payout details updated successfully.' });
});

// PARTNER SAVED PICKUP LOCATIONS (CLINIC / HOSPITAL / PRACTICE)
router.post('/locations', (req, res) => {
    const { partnerId, email, phone, label, pickupType = 'CLINIC_PICKUP', hospitalName = '', address = '', landmark = '', pincode = '517501', city = 'Tirupati', lat = null, lng = null, mapLink = '' } = req.body;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });
    if (!address.trim() && !mapLink.trim()) {
        return res.status(400).json({ success: false, error: 'Please provide an address or Google Maps link.' });
    }

    const parsed = (lat && lng) ? { lat: Number(lat), lng: Number(lng) } : parseCoordsFromMapLink(mapLink);
    const effectiveMapLink = mapLink.trim() || (parsed.lat && parsed.lng ? `https://maps.google.com/?q=${parsed.lat},${parsed.lng}` : '');

    const loc = {
        id: `PLOC-${Date.now().toString().slice(-6)}`,
        label: String(label || (pickupType === 'HOSPITAL_PICKUP' ? hospitalName || 'Hospital Pickup' : 'My Clinic / Practice')).trim(),
        pickupType: normalizePickupType(pickupType),
        hospitalName: String(hospitalName || '').trim(),
        address: String(address || '').trim(),
        landmark: String(landmark || '').trim(),
        pincode: String(pincode || '517501').trim(),
        city: String(city || 'Tirupati').trim(),
        lat: parsed.lat,
        lng: parsed.lng,
        mapLink: effectiveMapLink,
        createdAt: new Date().toISOString()
    };

    partner.savedLocations.unshift(loc);
    partner.updatedAt = new Date().toISOString();
    saveDbStore();
    return res.status(201).json({ success: true, location: loc, savedLocations: partner.savedLocations, message: `Saved location "${loc.label}".` });
});

router.delete('/locations/:locId', (req, res) => {
    const { locId } = req.params;
    const { partnerId, email, phone } = req.query;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    partner.savedLocations = (partner.savedLocations || []).filter(l => l.id !== locId);
    partner.updatedAt = new Date().toISOString();
    saveDbStore();
    return res.json({ success: true, savedLocations: partner.savedLocations });
});

router.get('/catalog', (req, res) => {
    const { partnerId, email, phone, search = '', type = 'ALL' } = req.query;
    const partner = findPartner({ partnerId, email, phone });
    const terms = partner?.commercialTerms || defaultCommercialTerms();

    const mapItem = (item, itemType) => {
        const basePrice = Math.max(0, Number(item.price || item.offerPrice || item.b2cPrice || item.mrp) || 0);
        const mrp = Math.max(basePrice, Number(item.mrp || basePrice) || basePrice);
        const maxAllowedPrice = computeMaxAllowedPrice(basePrice, mrp, terms);
        const baseShare = terms.commissionMode === 'PERCENTAGE'
            ? Math.round(basePrice * ((Number(terms.commissionValue) || 0) / 100))
            : Math.min(basePrice, Math.round(Number(terms.commissionValue) || 0));

        return {
            id: item.id || item.code,
            code: item.code || item.id || '',
            name: item.name || item.title || 'Diagnostic Test',
            aliases: Array.isArray(item.aliases) ? item.aliases.join(', ') : (item.aliases || ''),
            category: item.category || (itemType === 'PACKAGE' ? 'Health Packages' : itemType === 'PROFILE' ? 'Diagnostic Profiles' : 'Pathology'),
            itemType,
            sampleType: item.sampleType || 'SERUM',
            fasting: item.fasting || 'NO',
            tatHours: item.tatHours || item.tat || '24 hrs',
            parametersCount: item.parametersCount || (Array.isArray(item.tests) ? item.tests.length : 1),
            mrp,
            basePrice,
            maxAllowedPrice,
            partnerBaseShare: baseShare,
            partnerNetCost: Math.max(0, basePrice - baseShare)
        };
    };

    let items = [];
    if (type === 'ALL' || type === 'TEST') {
        items.push(...(catalogState.tests || []).map(t => mapItem(t, 'TEST')));
    }
    if (type === 'ALL' || type === 'PROFILE') {
        items.push(...(catalogState.profiles || []).map(p => mapItem(p, 'PROFILE')));
    }
    if (type === 'ALL' || type === 'PACKAGE') {
        items.push(...(catalogState.packages || []).map(pkg => mapItem(pkg, 'PACKAGE')));
    }

    const q = String(search || '').trim().toLowerCase();
    if (q) {
        items = items.filter(it =>
            it.name.toLowerCase().includes(q) ||
            it.code.toLowerCase().includes(q) ||
            it.category.toLowerCase().includes(q) ||
            it.aliases.toLowerCase().includes(q)
        );
    }

    res.json({
        success: true,
        commercialTerms: terms,
        totalMatches: items.length,
        items: items.slice(0, 120)
    });
});

// ONBOARDED PATIENTS LIST & NEW PATIENT ONBOARDING
router.get('/patients', (req, res) => {
    ensurePartnerStores();
    const { partnerId, email, phone } = req.query;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    const patients = dbStore.customers
        .filter(c => c.referredByPartnerId === partner.id)
        .map(c => {
            const pOrders = dbStore.orders.filter(o =>
                o.referredByPartnerId === partner.id &&
                (normalizePhoneDigits(o.phone || o.patientPhone) === normalizePhoneDigits(c.phone) || o.patientId === c.id)
            );
            return {
                id: c.id,
                name: c.name,
                phone: c.phone,
                email: c.email || '',
                age: c.age || '',
                gender: c.gender || 'Verified',
                city: c.city || 'Tirupati',
                address: (c.locations && c.locations[0]?.fullAddress) || c.address || '',
                pincode: (c.locations && c.locations[0]?.pincode) || c.pincode || '517501',
                patientAccessMode: normalizeAccessMode(c.patientAccessMode),
                onboardedAt: c.onboardedAt || c.memberSince || '',
                ordersCount: pOrders.length,
                lastOrderDate: pOrders[0]?.date || pOrders[0]?.createdAt || 'No orders yet'
            };
        });

    res.json({ success: true, patients });
});

router.post('/patients', (req, res) => {
    ensurePartnerStores();
    const {
        partnerId,
        partnerEmail,
        name,
        phone,
        email = '',
        age = 30,
        gender = 'Male',
        city = 'Tirupati',
        address = '',
        pincode = '517501',
        patientAccessMode = 'FULL_PORTAL_ACCESS'
    } = req.body;
    const partner = findPartner({ partnerId, email: partnerEmail });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });
    if (partner.status !== 'APPROVED') {
        return res.status(403).json({ success: false, error: 'Your Referral Partner account is pending Admin approval.' });
    }

    const cleanName = String(name || '').trim();
    const phoneDigits = normalizePhoneDigits(phone);
    const emailLower = normalizeEmail(email);
    const accessMode = normalizeAccessMode(patientAccessMode);

    if (!cleanName || phoneDigits.length < 10) {
        return res.status(400).json({ success: false, error: 'Patient Full Name and a valid 10-digit Mobile Number are required.' });
    }

    const formattedPhone = phoneDigits.length === 10 ? `+91 ${phoneDigits}` : String(phone).trim();

    // Duplicate-safe lookup: if patient already exists in dbStore.customers, link cleanly without duplicating!
    let customer = dbStore.customers.find(c =>
        (phoneDigits && normalizePhoneDigits(c.phone) === phoneDigits) ||
        (emailLower && normalizeEmail(c.email) === emailLower)
    );

    let alreadyExisted = false;
    if (customer) {
        alreadyExisted = true;
        if (!customer.referredByPartnerId) {
            customer.referredByPartnerId = partner.id;
            customer.referredByPartnerName = partner.name;
        }
        customer.patientAccessMode = accessMode;
        if (address && (!customer.locations || customer.locations.length === 0)) {
            customer.locations = [{ id: `LOC-${Date.now()}`, label: 'Home', fullAddress: address.trim(), pincode: pincode || '517501', isPrimary: true }];
        }
        customer.updatedAt = new Date().toISOString();
    } else {
        const custId = `CUST-${Math.floor(1000 + Math.random() * 9000)}`;
        customer = {
            id: custId,
            name: cleanName,
            phone: formattedPhone,
            email: emailLower,
            city: city || 'Tirupati',
            age: Number(age) || 30,
            gender: gender || 'Male',
            address: address.trim() || `${city || 'Tirupati'}`,
            pincode: pincode || '517501',
            referredByPartnerId: partner.id,
            referredByPartnerName: partner.name,
            patientAccessMode: accessMode,
            onboardedAt: new Date().toISOString(),
            memberSince: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
            locations: [
                { id: `LOC-${Date.now()}`, label: 'Home', fullAddress: address.trim() || 'Tirupati, AP', pincode: pincode || '517501', isPrimary: true }
            ],
            familyMembers: [],
            orderHistory: []
        };
        dbStore.customers.unshift(customer);
    }

    // Create a MedMarg portal login account ONLY if Referral Partner granted FULL_PORTAL_ACCESS!
    if (accessMode === 'FULL_PORTAL_ACCESS') {
        const existingUser = resolveUnifiedUser({ email: emailLower, phone: formattedPhone });
        if (!existingUser) {
            upsertUnifiedUser({
                id: customer.id,
                name: cleanName,
                email: emailLower,
                phone: formattedPhone,
                role: 'PATIENT',
                organization: `Referred by ${partner.name}`,
                provider: 'partner_onboarded',
                status: 'Active'
            });
        }
    }

    auditStore.logAuditAction({
        user: partner.name,
        role: 'REFERRAL_PARTNER',
        module: 'REFERRAL_PARTNER',
        action: alreadyExisted ? 'PATIENT_LINKED' : 'PATIENT_ONBOARDED',
        entityCode: customer.id,
        details: `${partner.name} (${partner.id}) onboarded patient ${customer.name} (${customer.phone}) [Access: ${accessMode}]`
    });

    saveDbStore();
    return res.status(alreadyExisted ? 200 : 201).json({
        success: true,
        alreadyExisted,
        patient: {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email || '',
            age: customer.age,
            gender: customer.gender,
            city: customer.city,
            address: (customer.locations && customer.locations[0]?.fullAddress) || customer.address || '',
            pincode: (customer.locations && customer.locations[0]?.pincode) || customer.pincode || '517501',
            patientAccessMode: accessMode
        },
        message: alreadyExisted
            ? `Existing patient ${customer.name} linked (Access: ${accessMode}).`
            : `Patient ${customer.name} onboarded (Access: ${accessMode}).`
    });
});

// UPDATE PATIENT DEFAULT ACCESS MODE
router.put('/patients/:patientId/access', (req, res) => {
    ensurePartnerStores();
    const { patientId } = req.params;
    const { partnerId, partnerEmail, patientAccessMode } = req.body;
    const partner = findPartner({ partnerId, email: partnerEmail });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    const customer = dbStore.customers.find(c => c.id === patientId && c.referredByPartnerId === partner.id);
    if (!customer) return res.status(404).json({ success: false, error: 'Patient not found in your roster.' });

    const nextMode = normalizeAccessMode(patientAccessMode);
    customer.patientAccessMode = nextMode;
    customer.updatedAt = new Date().toISOString();

    if (nextMode === 'FULL_PORTAL_ACCESS') {
        const existingUser = resolveUnifiedUser({ email: customer.email, phone: customer.phone });
        if (!existingUser) {
            upsertUnifiedUser({
                id: customer.id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                role: 'PATIENT',
                organization: `Referred by ${partner.name}`,
                provider: 'partner_onboarded',
                status: 'Active'
            });
        }
    }

    saveDbStore();
    return res.json({ success: true, patientAccessMode: nextMode, message: `Updated ${customer.name}'s access mode to ${nextMode}.` });
});

// REFERRED ORDERS LIST & BOOKING (WITH WALLET PAYMENT OR DOORSTEP COLLECTION)
router.get('/orders', (req, res) => {
    ensurePartnerStores();
    const { partnerId, email, phone } = req.query;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    const orders = dbStore.orders.filter(o => o.referredByPartnerId === partner.id);
    res.json({ success: true, orders, wallet: partner.wallet });
});

router.post('/orders', (req, res) => {
    ensurePartnerStores();
    const {
        partnerId,
        partnerEmail,
        patientId,
        patientName,
        patientPhone,
        patientEmail = '',
        address = '',
        landmark = '',
        city = 'Tirupati',
        pincode = '517501',
        scheduledDate = 'Today',
        slot = '07:30 AM - 08:30 AM',
        items = [],
        paymentMode = 'DOORSTEP_QR', // 'PARTNER_WALLET' | 'DOORSTEP_QR' | 'ONLINE_LINK'
        patientAccessMode,           // 'FULL_PORTAL_ACCESS' | 'TRACKING_LINK_ONLY' | 'PARTNER_ONLY'
        pickupType = 'HOME_PICKUP',  // 'HOME_PICKUP' | 'HOSPITAL_PICKUP' | 'CLINIC_PICKUP'
        hospitalDetails = null,      // { hospitalName, wardBed, attendantContact }
        pickupLocation = null,       // { lat, lng, mapLink, landmark }
        notes = ''
    } = req.body;

    const partner = findPartner({ partnerId, email: partnerEmail });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });
    if (partner.status !== 'APPROVED') {
        return res.status(403).json({ success: false, error: 'Your Referral Partner account must be APPROVED by Admin before booking orders.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Please select at least one test, profile, or health package.' });
    }

    const cleanName = String(patientName || '').trim();
    const phoneDigits = normalizePhoneDigits(patientPhone);
    if (!cleanName || phoneDigits.length < 10) {
        return res.status(400).json({ success: false, error: 'Patient Name and a valid 10-digit Mobile Number are required.' });
    }

    const cleanPickupType = normalizePickupType(pickupType);
    const cleanHospital = cleanPickupType === 'HOSPITAL_PICKUP' ? {
        hospitalName: String(hospitalDetails?.hospitalName || '').trim(),
        wardBed: String(hospitalDetails?.wardBed || '').trim(),
        attendantContact: String(hospitalDetails?.attendantContact || '').trim()
    } : null;

    if (cleanPickupType === 'HOSPITAL_PICKUP' && !cleanHospital?.hospitalName) {
        return res.status(400).json({ success: false, error: 'Hospital Name is required when scheduling a Hospital Pickup.' });
    }

    const rawMapLink = String(pickupLocation?.mapLink || '').trim();
    const parsedCoords = (pickupLocation?.lat && pickupLocation?.lng)
        ? { lat: Number(pickupLocation.lat), lng: Number(pickupLocation.lng) }
        : parseCoordsFromMapLink(rawMapLink);
    const effectiveMapLink = rawMapLink || (parsedCoords.lat && parsedCoords.lng ? `https://maps.google.com/?q=${parsedCoords.lat},${parsedCoords.lng}` : '');

    if (!String(address || '').trim() && !effectiveMapLink && !cleanHospital?.hospitalName) {
        return res.status(400).json({ success: false, error: 'Please enter a pickup address or provide a GPS / Google Maps location link.' });
    }

    // 1. Validate & calculate order financials against partner's Admin-approved commercial terms
    const calc = calculateOrderFinancials(items, partner.commercialTerms);
    if (calc.error) {
        return res.status(400).json({ success: false, error: calc.error });
    }

    // 2. If Partner chose to pay from Wallet Balance, verify sufficient available balance
    const isWalletPay = paymentMode === 'PARTNER_WALLET';
    if (isWalletPay && (partner.wallet.availableBalance || 0) < calc.medmargNetCost) {
        return res.status(400).json({
            success: false,
            error: `Insufficient Available Wallet Balance. MedMarg net settlement cost is ₹${calc.medmargNetCost}, while your Available Balance is ₹${partner.wallet.availableBalance || 0}.`
        });
    }

    // 3. Ensure patient exists in dbStore.customers
    const formattedPhone = phoneDigits.length === 10 ? `+91 ${phoneDigits}` : String(patientPhone).trim();
    let customer = dbStore.customers.find(c =>
        (patientId && c.id === patientId) ||
        normalizePhoneDigits(c.phone) === phoneDigits
    );
    const effectiveAccessMode = normalizeAccessMode(patientAccessMode || customer?.patientAccessMode || 'FULL_PORTAL_ACCESS');

    if (!customer) {
        customer = {
            id: patientId || `CUST-${Math.floor(1000 + Math.random() * 9000)}`,
            name: cleanName,
            phone: formattedPhone,
            email: normalizeEmail(patientEmail),
            city,
            address: address || `${city}`,
            pincode,
            referredByPartnerId: partner.id,
            referredByPartnerName: partner.name,
            patientAccessMode: effectiveAccessMode,
            onboardedAt: new Date().toISOString(),
            memberSince: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
            locations: [{ id: `LOC-${Date.now()}`, label: 'Home', fullAddress: address || 'Tirupati, AP', pincode, isPrimary: true }],
            familyMembers: [],
            orderHistory: []
        };
        dbStore.customers.unshift(customer);
    }

    // Only create a portal login user when FULL_PORTAL_ACCESS is explicitly enabled
    if (effectiveAccessMode === 'FULL_PORTAL_ACCESS') {
        const existingUser = resolveUnifiedUser({ email: normalizeEmail(patientEmail || customer.email), phone: formattedPhone });
        if (!existingUser) {
            upsertUnifiedUser({
                id: customer.id,
                name: cleanName,
                email: normalizeEmail(patientEmail || customer.email),
                phone: formattedPhone,
                role: 'PATIENT',
                organization: `Referred by ${partner.name}`,
                provider: 'partner_onboarded',
                status: 'Active'
            });
        }
    }

    // 4. Assign zone phlebotomist cleanly (same logic as orderRoutes.js)
    const matchedZone = (dbStore.territories && dbStore.territories.find(t => Array.isArray(t.pincodes) && t.pincodes.includes(pincode))) ||
        (dbStore.territories && dbStore.territories[0]) ||
        { name: 'Tirupati Central Zone', primaryAgentId: 'AG-01' };
    const primaryAgent = (dbStore.salariedAgents && dbStore.salariedAgents.find(a => a.id === matchedZone.primaryAgentId)) ||
        { name: 'Ramesh Kumar', id: 'AG-01', phone: '+91 98765 11223' };

    const orderId = `MM-RP-${Math.floor(1000 + Math.random() * 9000)}`;
    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    const allowPublicTrack = effectiveAccessMode !== 'PARTNER_ONLY';
    const trackingCode = allowPublicTrack ? crypto.randomBytes(4).toString('hex').toUpperCase() : '';

    const fullPickupAddress = cleanPickupType === 'HOSPITAL_PICKUP'
        ? [cleanHospital.hospitalName, cleanHospital.wardBed ? `Ward/Bed: ${cleanHospital.wardBed}` : '', address, landmark ? `Landmark: ${landmark}` : ''].filter(Boolean).join(', ')
        : [address || (customer.locations && customer.locations[0]?.fullAddress) || 'Tirupati, AP', landmark ? `Landmark: ${landmark}` : ''].filter(Boolean).join(', ');

    const newOrder = {
        id: orderId,
        patientId: customer.id,
        patientName: cleanName,
        careSeekerName: cleanName,
        phone: formattedPhone,
        patientPhone: formattedPhone,
        patientEmail: normalizeEmail(patientEmail || customer.email),
        city,
        pincode,
        address: fullPickupAddress,
        // Pickup Type & Exact GPS/Map Location
        pickupType: cleanPickupType,
        hospitalDetails: cleanHospital,
        pickupLocation: {
            address: String(address || '').trim(),
            landmark: String(landmark || pickupLocation?.landmark || '').trim(),
            pincode,
            city,
            lat: parsedCoords.lat,
            lng: parsedCoords.lng,
            mapLink: effectiveMapLink
        },
        // 3-Level Patient Access Control
        patientAccessMode: effectiveAccessMode,
        items: calc.validatedItems.map(i => i.name).join(', '),
        itemsDetails: calc.validatedItems,
        // Patient-facing price (shown on customer receipt & public tracking — hides internal B2B margin!)
        amount: calc.patientTotal,
        totalAmount: calc.patientTotal,
        // Internal Referral Partner Accounting
        referredByPartnerId: partner.id,
        referredByPartnerName: partner.name,
        referredByPartnerEmail: partner.email || '',
        referredByPartnerPhone: partner.phone || '',
        referredByPartnerProfession: partner.profession,
        referralCodeUsed: partner.referralCode,
        medmargBaseTotal: calc.baseTotal,
        partnerMarkupTotal: calc.extraMarkup,
        partnerBaseShare: calc.baseShare,
        partnerMarkupShare: calc.partnerMarkupShare,
        partnerEarning: calc.partnerEarning,
        medmargNetCost: calc.medmargNetCost,
        commissionStatus: isWalletPay ? 'SETTLED_VIA_WALLET' : 'PENDING_COLLECTION',
        // Operations & Tracking
        status: 'ASSIGNED',
        assignedAgent: `${primaryAgent.name} (${primaryAgent.id})`,
        phleboName: `${primaryAgent.name} (Certified Phlebotomist)`,
        phleboPhone: primaryAgent.phone || '+91 98765 11223',
        otp,
        handoverOtp: otp,
        trackingCode,
        trackingUrl: allowPublicTrack ? `https://medmarg.com/track/${orderId}?code=${trackingCode}` : '',
        slot,
        date: scheduledDate,
        paymentMode,
        paymentStatus: isWalletPay ? 'PAID_BY_PARTNER_WALLET' : (paymentMode === 'ONLINE_LINK' ? 'PENDING_ONLINE' : 'PENDING_DOORSTEP'),
        notes,
        createdAt: new Date().toISOString()
    };

    dbStore.orders.unshift(newOrder);

    // 5. Update Partner Wallet & Ledger
    if (isWalletPay) {
        partner.wallet.availableBalance = Math.max(0, Math.round((partner.wallet.availableBalance || 0) - calc.medmargNetCost));
        partner.wallet.totalSpentOnOrders = Math.round((partner.wallet.totalSpentOnOrders || 0) + calc.medmargNetCost);

        recordLedgerEntry({
            partnerId: partner.id,
            partnerName: partner.name,
            type: 'WALLET_ORDER_DEBIT',
            amount: -calc.medmargNetCost,
            orderId,
            note: `Paid MedMarg net cost ₹${calc.medmargNetCost} from wallet for patient ${cleanName} (Patient Quote: ₹${calc.patientTotal}, Your Retained Margin: ₹${calc.partnerEarning})`,
            balanceAfter: partner.wallet.availableBalance
        });
    } else {
        partner.wallet.pendingBalance = Math.round((partner.wallet.pendingBalance || 0) + calc.partnerEarning);

        recordLedgerEntry({
            partnerId: partner.id,
            partnerName: partner.name,
            type: 'CREDIT_PENDING',
            amount: calc.partnerEarning,
            orderId,
            note: `Pending earning ₹${calc.partnerEarning} for ${cleanName} (unlocks upon sample collection & payment)`,
            balanceAfter: partner.wallet.availableBalance
        });
    }

    auditStore.logAuditAction({
        user: partner.name,
        role: 'REFERRAL_PARTNER',
        module: 'REFERRAL_PARTNER',
        action: 'REFERRED_ORDER_BOOKED',
        entityCode: orderId,
        details: `${partner.name} booked ${orderId} for ${cleanName} (${formattedPhone}) | Patient Price: ₹${calc.patientTotal} | Base: ₹${calc.baseTotal} | Partner Earning: ₹${calc.partnerEarning} | Mode: ${paymentMode}`
    });

    saveDbStore();

    return res.status(201).json({
        success: true,
        order: newOrder,
        wallet: partner.wallet,
        trackingUrl: newOrder.trackingUrl,
        trackingCode,
        message: isWalletPay
            ? `Order ${orderId} booked! ₹${calc.medmargNetCost} deducted from wallet (you keep ₹${calc.partnerEarning} when collecting ₹${calc.patientTotal} from patient).`
            : `Order ${orderId} booked! ₹${calc.partnerEarning} added to Pending Earnings (unlocks after sample collection).`
    });
});

// UPDATE AN EXISTING REFERRED ORDER'S PATIENT ACCESS MODE
router.put('/orders/:orderId/access', (req, res) => {
    ensurePartnerStores();
    const { orderId } = req.params;
    const { partnerId, partnerEmail, patientAccessMode } = req.body;
    const partner = findPartner({ partnerId, email: partnerEmail });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    const order = dbStore.orders.find(o => o.id === orderId && o.referredByPartnerId === partner.id);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found.' });

    const nextMode = normalizeAccessMode(patientAccessMode);
    order.patientAccessMode = nextMode;

    if (nextMode === 'PARTNER_ONLY') {
        order.trackingCode = '';
        order.trackingUrl = '';
    } else {
        if (!order.trackingCode) {
            order.trackingCode = crypto.randomBytes(4).toString('hex').toUpperCase();
        }
        order.trackingUrl = `https://medmarg.com/track/${order.id}?code=${order.trackingCode}`;
        if (nextMode === 'FULL_PORTAL_ACCESS') {
            const existingUser = resolveUnifiedUser({ email: order.patientEmail, phone: order.phone });
            if (!existingUser) {
                upsertUnifiedUser({
                    id: order.patientId || `CUST-${Math.floor(1000 + Math.random() * 9000)}`,
                    name: order.patientName,
                    email: order.patientEmail || '',
                    phone: order.phone,
                    role: 'PATIENT',
                    organization: `Referred by ${partner.name}`,
                    provider: 'partner_onboarded',
                    status: 'Active'
                });
            }
        }
    }

    order.updatedAt = new Date().toISOString();
    saveDbStore();
    return res.json({ success: true, order, message: `Order ${order.id} access mode updated to ${nextMode}.` });
});

// LEDGER & PAYOUT REQUESTS
router.get('/ledger', (req, res) => {
    ensurePartnerStores();
    const { partnerId, email, phone } = req.query;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    const ledger = (dbStore.partnerLedger || []).filter(l => l.partnerId === partner.id);
    const payouts = (dbStore.partnerPayouts || []).filter(p => p.partnerId === partner.id);

    res.json({
        success: true,
        wallet: partner.wallet,
        payoutDetails: partner.payoutDetails,
        minPayoutAmount: partner.commercialTerms?.minPayoutAmount || 500,
        ledger,
        payouts
    });
});

router.post('/payouts/request', (req, res) => {
    ensurePartnerStores();
    const { partnerId, email, phone, amount, method, upiId, bankName, accountNumber, ifscCode, accountHolderName } = req.body;
    const partner = findPartner({ partnerId, email, phone });
    if (!partner) return res.status(404).json({ success: false, error: 'Referral Partner not found.' });

    const reqAmount = Math.round(Number(amount) || 0);
    const minPayout = partner.commercialTerms?.minPayoutAmount || 500;
    const avail = Math.round(partner.wallet?.availableBalance || 0);

    if (reqAmount < minPayout) {
        return res.status(400).json({ success: false, error: `Minimum payout request amount is ₹${minPayout}.` });
    }
    if (reqAmount > avail) {
        return res.status(400).json({ success: false, error: `Requested amount ₹${reqAmount} exceeds Available Balance ₹${avail}.` });
    }

    const effectiveMethod = method || partner.payoutDetails.method || 'UPI';
    const effectiveUpi = (upiId !== undefined ? String(upiId).trim() : partner.payoutDetails.upiId) || '';
    const effectiveAcc = (accountNumber !== undefined ? String(accountNumber).trim() : partner.payoutDetails.accountNumber) || '';
    const effectiveIfsc = (ifscCode !== undefined ? String(ifscCode).trim().toUpperCase() : partner.payoutDetails.ifscCode) || '';

    if (effectiveMethod === 'UPI' && !effectiveUpi) {
        return res.status(400).json({ success: false, error: 'Please provide your UPI ID (VPA) before requesting a UPI payout.' });
    }
    if (effectiveMethod === 'BANK' && (!effectiveAcc || !effectiveIfsc)) {
        return res.status(400).json({ success: false, error: 'Please provide Bank Account Number and IFSC code for Bank Transfer.' });
    }

    // Persist updated payout details too
    partner.payoutDetails = {
        method: effectiveMethod,
        upiId: effectiveUpi,
        accountHolderName: accountHolderName || partner.payoutDetails.accountHolderName || partner.name,
        bankName: bankName || partner.payoutDetails.bankName || '',
        accountNumber: effectiveAcc,
        ifscCode: effectiveIfsc
    };

    partner.wallet.availableBalance = Math.max(0, avail - reqAmount);
    partner.wallet.lockedForPayout = Math.round((partner.wallet.lockedForPayout || 0) + reqAmount);

    const payout = {
        id: `PAYOUT-${Date.now().toString().slice(-6)}`,
        partnerId: partner.id,
        partnerName: partner.name,
        partnerPhone: partner.phone,
        partnerEmail: partner.email,
        amount: reqAmount,
        method: effectiveMethod,
        destination: effectiveMethod === 'UPI' ? effectiveUpi : `${partner.payoutDetails.bankName || 'Bank'} • ****${effectiveAcc.slice(-4)} (${effectiveIfsc})`,
        payoutDetailsSnapshot: { ...partner.payoutDetails },
        status: 'PENDING',
        utrNumber: '',
        remarks: '',
        requestedAt: new Date().toISOString()
    };

    dbStore.partnerPayouts.unshift(payout);

    recordLedgerEntry({
        partnerId: partner.id,
        partnerName: partner.name,
        type: 'PAYOUT_REQUEST',
        amount: -reqAmount,
        payoutId: payout.id,
        note: `Payout requested via ${effectiveMethod} (${payout.destination}) — awaiting Admin settlement`,
        balanceAfter: partner.wallet.availableBalance
    });

    auditStore.logAuditAction({
        user: partner.name,
        role: 'REFERRAL_PARTNER',
        module: 'REFERRAL_PARTNER',
        action: 'PAYOUT_REQUESTED',
        entityCode: payout.id,
        details: `${partner.name} requested payout of ₹${reqAmount} via ${effectiveMethod} (${payout.destination})`
    });

    saveDbStore();
    return res.status(201).json({
        success: true,
        payout,
        wallet: partner.wallet,
        message: `Payout request ${payout.id} for ₹${reqAmount} submitted to MedMarg Finance.`
    });
});

// =========================================================================
// 4. PUBLIC PATIENT ORDER TRACKING (TOKEN OR PHONE LAST-4 VERIFIED)
// Strictly returns patient-safe fields — NEVER exposes B2B margins/commissions!
// =========================================================================
router.get('/track/:orderId', (req, res) => {
    ensurePartnerStores();
    const { orderId } = req.params;
    const { code = '', phone = '' } = req.query;

    const order = dbStore.orders.find(o => String(o.id || '').toLowerCase() === String(orderId || '').trim().toLowerCase());
    if (!order) {
        return res.status(404).json({ success: false, error: 'Order not found. Please check your Order ID.' });
    }

    // Enforce Partner-Only privacy mode (blocks public tracking & report access)
    if (String(order.patientAccessMode || '').toUpperCase() === 'PARTNER_ONLY') {
        return res.status(403).json({
            success: false,
            partnerManaged: true,
            referredByPartnerName: order.referredByPartnerName || 'your healthcare provider',
            error: `This order is managed directly by ${order.referredByPartnerName || 'your healthcare provider'}. Please contact them for sample collection updates and your lab report.`
        });
    }

    const cleanCode = String(code || '').trim().toUpperCase();
    const phoneDigits = normalizePhoneDigits(phone);
    const orderPhoneDigits = normalizePhoneDigits(order.phone || order.patientPhone);

    const codeMatches = cleanCode && order.trackingCode && cleanCode === String(order.trackingCode).toUpperCase();
    const phoneMatches = phoneDigits.length >= 4 && orderPhoneDigits && orderPhoneDigits.endsWith(phoneDigits.slice(-4));

    if (!codeMatches && !phoneMatches) {
        return res.status(403).json({
            success: false,
            requiresVerification: true,
            error: 'Please enter the last 4 digits of your registered mobile number (or use the tracking link shared with you) to view order details.'
        });
    }

    // Strictly patient-safe payload (zero internal B2B share/markup disclosure)
    const safeItems = Array.isArray(order.itemsDetails) && order.itemsDetails.length > 0
        ? order.itemsDetails.map(i => ({
            name: i.name,
            sampleType: i.sampleType || 'SERUM',
            fasting: i.fasting || 'NO',
            price: i.patientPrice ?? i.price ?? 0
        }))
        : String(order.items || '').split(',').map(s => s.trim()).filter(Boolean).map(name => ({ name, price: null }));

    res.json({
        success: true,
        order: {
            id: order.id,
            patientName: order.patientName || order.careSeekerName,
            city: order.city || 'Tirupati',
            address: order.address || '',
            pickupType: order.pickupType || 'HOME_PICKUP',
            hospitalDetails: order.hospitalDetails || null,
            pickupLocation: order.pickupLocation || null,
            date: order.date || 'Today',
            slot: order.slot || 'Scheduled',
            status: order.status || 'ASSIGNED',
            items: safeItems,
            itemsSummary: order.items,
            totalAmount: order.totalAmount || order.amount || 0,
            paymentMode: order.paymentMode === 'PARTNER_WALLET' ? 'PAID_AT_CLINIC' : (order.paymentMode || 'DOORSTEP_QR'),
            paymentStatus: order.paymentMode === 'PARTNER_WALLET' ? 'PAID' : (order.paymentStatus || 'PENDING'),
            phleboName: order.phleboName || order.assignedAgent || 'Assigning Certified Phlebotomist',
            phleboPhone: order.phleboPhone || '',
            handoverOtp: order.handoverOtp || order.otp || '',
            referredByPartnerName: order.referredByPartnerName || null,
            referredByPartnerProfession: order.referredByPartnerProfession || null,
            reportUrl: order.reportPdfUrl || order.driveReport || order.reportUrl || null,
            createdAt: order.createdAt
        }
    });
});

module.exports = {
    referralPartnerRouter: router,
    syncPartnerCommissionForOrder
};
