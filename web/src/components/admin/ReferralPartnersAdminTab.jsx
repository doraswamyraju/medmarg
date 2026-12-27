import React, { useState, useEffect, useCallback } from 'react';
import {
  HeartHandshake,
  Percent,
  CheckCircle2,
  Clock,
  Wallet,
  Plus,
  RefreshCw,
  Sliders,
  Ban,
  Search,
  IndianRupee,
  X,
  ExternalLink,
  Unlock
} from 'lucide-react';

const PROFESSIONS = [
  'Doctor (MBBS / MD / Specialist)',
  'Nurse / Staff Nurse / ANM',
  'Pharmacist / Chemist',
  'Lab Technician / DMLT',
  'Physiotherapist',
  'Dietitian / Nutritionist',
  'Compounder / Clinic Assistant',
  'ASHA / Community Health Worker',
  'Clinic / Hospital Coordinator',
  'Other Healthcare Professional'
];

export default function ReferralPartnersAdminTab({ API_BASE, safeFetch, currentUser }) {
  const [subTab, setSubTab] = useState('PARTNERS'); // PARTNERS | PAYOUTS | REFERRED_ORDERS
  const [partners, setPartners] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [referredOrders, setReferredOrders] = useState([]);
  const [summary, setSummary] = useState({
    totalPartners: 0,
    approvedPartners: 0,
    pendingApprovals: 0,
    pendingPayoutsCount: 0,
    pendingPayoutsAmount: 0,
    totalWalletLiability: 0
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [toast, setToast] = useState('');

  // Negotiate / Approve Terms Modal
  const [editingPartner, setEditingPartner] = useState(null);
  const [termsForm, setTermsForm] = useState({
    status: 'APPROVED',
    profession: '',
    qualification: '',
    registrationNo: '',
    organization: '',
    commissionMode: 'PERCENTAGE',
    commissionValue: 20,
    allowPriceMarkup: true,
    markupPartnerSharePercent: 100,
    markupCapMode: 'MRP',
    markupCapValue: 30,
    minPayoutAmount: 500,
    notes: ''
  });
  const [savingTerms, setSavingTerms] = useState(false);

  // Add New Partner Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    profession: PROFESSIONS[0],
    qualification: '',
    registrationNo: '',
    organization: '',
    city: 'Tirupati',
    commissionMode: 'PERCENTAGE',
    commissionValue: 20,
    allowPriceMarkup: true,
    markupPartnerSharePercent: 100,
    markupCapMode: 'MRP',
    markupCapValue: 30,
    minPayoutAmount: 500
  });
  const [creating, setCreating] = useState(false);

  // Payout Processing Modal
  const [processingPayout, setProcessingPayout] = useState(null);
  const [utrInput, setUtrInput] = useState('');
  const [remarksInput, setRemarksInput] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/referral/admin/list`);
      const data = await res.json();
      if (data && data.success) {
        setPartners(data.partners || []);
        setPayouts(data.payouts || []);
        setReferredOrders(data.referredOrders || []);
        setSummary(data.summary || {});
      }
    } catch (err) {
      console.error('Failed to load referral partners:', err);
    } finally {
      setLoading(false);
    }
  }, [API_BASE, safeFetch]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openNegotiateModal = (p) => {
    const t = p.commercialTerms || {};
    setEditingPartner(p);
    setTermsForm({
      status: p.status === 'PENDING_APPROVAL' ? 'APPROVED' : (p.status || 'APPROVED'),
      profession: p.profession || PROFESSIONS[0],
      qualification: p.qualification || '',
      registrationNo: p.registrationNo || '',
      organization: p.organization || '',
      commissionMode: t.commissionMode || 'PERCENTAGE',
      commissionValue: t.commissionValue ?? 20,
      allowPriceMarkup: t.allowPriceMarkup !== false,
      markupPartnerSharePercent: t.markupPartnerSharePercent ?? 100,
      markupCapMode: t.markupCapMode || 'MRP',
      markupCapValue: t.markupCapValue ?? 30,
      minPayoutAmount: t.minPayoutAmount ?? 500,
      notes: p.notes || ''
    });
  };

  const handleSaveTerms = async (e) => {
    e.preventDefault();
    if (!editingPartner) return;
    setSavingTerms(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/referral/admin/${encodeURIComponent(editingPartner.id)}/terms`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...termsForm,
          actor: currentUser?.name || 'Super Admin'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingPartner(null);
        showToast(`✅ ${data.message}`);
        await fetchData();
      } else {
        alert(data?.error || 'Failed to save commercial terms.');
      }
    } catch (err) {
      alert('Network error while saving terms.');
    } finally {
      setSavingTerms(false);
    }
  };

  const handleCreatePartner = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/referral/admin/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createForm.name,
          email: createForm.email,
          phone: createForm.phone,
          password: createForm.password,
          profession: createForm.profession,
          qualification: createForm.qualification,
          registrationNo: createForm.registrationNo,
          organization: createForm.organization,
          city: createForm.city,
          commercialTerms: {
            commissionMode: createForm.commissionMode,
            commissionValue: Number(createForm.commissionValue) || 0,
            allowPriceMarkup: Boolean(createForm.allowPriceMarkup),
            markupPartnerSharePercent: Number(createForm.markupPartnerSharePercent) ?? 100,
            markupCapMode: createForm.markupCapMode,
            markupCapValue: Number(createForm.markupCapValue) || 0,
            minPayoutAmount: Number(createForm.minPayoutAmount) || 500
          },
          actor: currentUser?.name || 'Super Admin'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowCreateModal(false);
        setCreateForm({
          name: '', email: '', phone: '', password: '', profession: PROFESSIONS[0],
          qualification: '', registrationNo: '', organization: '', city: 'Tirupati',
          commissionMode: 'PERCENTAGE', commissionValue: 20, allowPriceMarkup: true,
          markupPartnerSharePercent: 100, markupCapMode: 'MRP', markupCapValue: 30, minPayoutAmount: 500
        });
        showToast(`✅ Referral Partner ${data.partner.name} created & activated!`);
        await fetchData();
      } else {
        alert(`⚠️ ${data?.error || 'Could not create partner.'}`);
      }
    } catch (err) {
      alert('Network error while creating referral partner.');
    } finally {
      setCreating(false);
    }
  };

  const handleProcessPayout = async (action) => {
    if (!processingPayout) return;
    if (action === 'APPROVE_PAID' && !utrInput.trim()) {
      alert('Please enter UTR / Bank / UPI transaction reference number.');
      return;
    }
    setSavingPayout(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/referral/admin/payouts/${encodeURIComponent(processingPayout.id)}/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          utrNumber: utrInput.trim(),
          remarks: remarksInput.trim(),
          actor: currentUser?.name || 'Super Admin'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProcessingPayout(null);
        setUtrInput('');
        setRemarksInput('');
        showToast(`✅ ${data.message}`);
        await fetchData();
      } else {
        alert(data?.error || 'Failed to process payout.');
      }
    } catch (err) {
      alert('Network error while processing payout.');
    } finally {
      setSavingPayout(false);
    }
  };

  const handleManualUnlockCommission = async (orderId) => {
    if (!window.confirm(`Unlock pending commission for order ${orderId} into the Referral Partner's Available Wallet now?`)) return;
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/referral/admin/orders/${encodeURIComponent(orderId)}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: currentUser?.name || 'Super Admin' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`✅ ${data.message}`);
        await fetchData();
      } else {
        alert(data?.error || 'Could not unlock commission.');
      }
    } catch (err) {
      alert('Network error.');
    }
  };

  const filteredPartners = partners.filter(p => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (p.name || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.profession || '').toLowerCase().includes(q) ||
        (p.referralCode || '').toLowerCase().includes(q);
    }
    return true;
  });

  // Live preview example inside Negotiate Modal (Base ₹1,000, MRP ₹1,400, Partner quotes ₹1,200)
  const previewBase = 1000;
  const previewQuoted = termsForm.allowPriceMarkup ? 1200 : 1000;
  const previewExtra = Math.max(0, previewQuoted - previewBase);
  const previewBaseShare = termsForm.commissionMode === 'FIXED_PER_ORDER'
    ? Math.min(previewBase, Number(termsForm.commissionValue) || 0)
    : Math.round(previewBase * ((Number(termsForm.commissionValue) || 0) / 100));
  const previewMarkupShare = Math.round(previewExtra * ((Number(termsForm.markupPartnerSharePercent) || 0) / 100));
  const previewPartnerTotal = previewBaseShare + previewMarkupShare;
  const previewMedmargNet = previewQuoted - previewPartnerTotal;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, #004D40 0%, #006B70 60%, #0F766E 100%)',
        borderRadius: '16px',
        padding: '1.4rem 1.6rem',
        color: '#FFFFFF',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
            <HeartHandshake size={20} color="#FDE047" />
            <span style={{ fontSize: '0.74rem', fontWeight: '800', letterSpacing: '0.08em', color: '#99F6E4', textTransform: 'uppercase' }}>
              B2B Healthcare Referral Network
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900' }}>Referral Partners, Commercial Terms & Payouts</h2>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: '#CCFBF1' }}>
            Approve Doctors, Nurses & Healthcare Professionals, negotiate case-by-case profit share & markup caps, and settle partner wallet payouts.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.62rem 1.05rem', borderRadius: '10px', border: 'none',
              backgroundColor: '#FBBF24', color: '#0F172A', fontWeight: '900', fontSize: '0.83rem', cursor: 'pointer'
            }}
          >
            <Plus size={16} /> Add Referral Partner
          </button>
          <button
            onClick={fetchData}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.62rem 1rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.3)',
              backgroundColor: 'rgba(255,255,255,0.12)', color: '#FFFFFF', fontWeight: '700', fontSize: '0.82rem', cursor: 'pointer'
            }}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div style={{
          padding: '0.85rem 1.1rem', borderRadius: '12px', backgroundColor: '#ECFDF5',
          border: '1px solid #6EE7B7', color: '#065F46', fontWeight: '700', fontSize: '0.85rem',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <span>{toast}</span>
          <button onClick={() => setToast('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46' }}><X size={16} /></button>
        </div>
      )}

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem' }}>
        {[
          { label: 'Total Referral Partners', value: summary.totalPartners || 0, color: '#006B70' },
          { label: 'Active / Approved', value: summary.approvedPartners || 0, color: '#059669' },
          { label: 'Pending Approval', value: summary.pendingApprovals || 0, color: '#D97706' },
          { label: 'Pending Payouts', value: `${summary.pendingPayoutsCount || 0} (₹${(summary.pendingPayoutsAmount || 0).toLocaleString()})`, color: '#DC2626' },
          { label: 'Available Wallet Liability', value: `₹${(summary.totalWalletLiability || 0).toLocaleString()}`, color: '#7C3AED' },
          { label: 'Referred Orders', value: referredOrders.length, color: '#2563EB' }
        ].map((k, idx) => (
          <div key={idx} style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', padding: '1rem 1.1rem', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748B', textTransform: 'uppercase' }}>{k.label}</div>
            <div style={{ fontSize: '1.45rem', fontWeight: '900', color: k.color, marginTop: '0.25rem' }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: '#FFFFFF', padding: '0.45rem', borderRadius: '12px', border: '1px solid #E2E8F0', flexWrap: 'wrap' }}>
        {[
          { key: 'PARTNERS', label: `1. Partners & Negotiated Terms (${partners.length})` },
          { key: 'PAYOUTS', label: `2. Payout Requests (${payouts.filter(p => p.status === 'PENDING').length} Pending)` },
          { key: 'REFERRED_ORDERS', label: `3. Referred Orders & Settlements (${referredOrders.length})` }
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setSubTab(t.key)}
            style={{
              padding: '0.6rem 1.05rem', borderRadius: '9px', border: 'none', cursor: 'pointer',
              backgroundColor: subTab === t.key ? '#006B70' : 'transparent',
              color: subTab === t.key ? '#FFFFFF' : '#475569',
              fontWeight: '800', fontSize: '0.82rem'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: PARTNERS & COMMERCIAL TERMS */}
      {subTab === 'PARTNERS' && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
          <div style={{ padding: '1rem', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by partner name, profession, phone, email, or referral code..."
                style={{ width: '100%', padding: '0.6rem 0.9rem 0.6rem 2.3rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.84rem', boxSizing: 'border-box' }}
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              style={{ padding: '0.6rem 0.9rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.83rem', fontWeight: '700' }}
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>

          {loading ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>Loading referral partners...</div>
          ) : filteredPartners.length === 0 ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
              No referral partners yet. Click <strong>"Add Referral Partner"</strong> above or wait for healthcare professionals to register.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '0.85rem 1rem' }}>Partner & Profession</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Agreed Profit Share</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Price Markup Policy</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Wallet & Orders</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPartners.map(p => {
                    const t = p.commercialTerms || {};
                    const w = p.wallet || {};
                    const isPending = p.status === 'PENDING_APPROVAL';
                    const isSuspended = p.status === 'SUSPENDED';
                    return (
                      <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: '800', color: '#0F172A' }}>{p.name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#006B70', fontWeight: '700' }}>{p.profession} {p.qualification ? `• ${p.qualification}` : ''}</div>
                          <div style={{ fontSize: '0.73rem', color: '#64748B' }}>{p.email || 'No email'} • {p.phone} • Code: <strong>{p.referralCode}</strong></div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: '900', color: '#0F172A' }}>
                            {t.commissionMode === 'FIXED_PER_ORDER' ? `₹${t.commissionValue} / order` : `${t.commissionValue}% of Base`}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Min Payout: ₹{t.minPayoutAmount || 500}</div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          {t.allowPriceMarkup ? (
                            <div>
                              <span style={{ fontSize: '0.72rem', fontWeight: '800', backgroundColor: '#ECFDF5', color: '#047857', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                                Allowed ({t.markupPartnerSharePercent}% to Partner)
                              </span>
                              <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.2rem' }}>
                                Cap: {t.markupCapMode === 'MRP' ? 'Up to MRP' : t.markupCapMode === 'MAX_PERCENT' ? `Max +${t.markupCapValue}%` : t.markupCapMode === 'MAX_AMOUNT' ? `Max +₹${t.markupCapValue}` : 'Unlimited'}
                              </div>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.72rem', fontWeight: '800', backgroundColor: '#F1F5F9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                              Fixed MedMarg Price Only
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: '800', color: '#047857' }}>Avail: ₹{(w.availableBalance || 0).toLocaleString()}</div>
                          <div style={{ fontSize: '0.73rem', color: '#D97706' }}>Pending: ₹{(w.pendingBalance || 0).toLocaleString()}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{p.stats?.totalOrders || 0} orders • {p.stats?.onboardedPatients || 0} patients</div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                            padding: '0.22rem 0.55rem', borderRadius: '8px', fontWeight: '800', fontSize: '0.73rem',
                            backgroundColor: isPending ? '#FEF3C7' : isSuspended ? '#FEE2E2' : '#ECFDF5',
                            color: isPending ? '#B45309' : isSuspended ? '#B91C1C' : '#047857'
                          }}>
                            {isPending ? <Clock size={12} /> : isSuspended ? <Ban size={12} /> : <CheckCircle2 size={12} />}
                            {p.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                          <button
                            onClick={() => openNegotiateModal(p)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                              padding: '0.45rem 0.8rem', borderRadius: '8px', border: 'none',
                              backgroundColor: isPending ? '#D97706' : '#006B70', color: '#FFFFFF',
                              fontWeight: '800', fontSize: '0.76rem', cursor: 'pointer'
                            }}
                          >
                            <Sliders size={13} />
                            {isPending ? 'Negotiate & Approve' : 'Edit Terms'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: PAYOUT REQUESTS */}
      {subTab === 'PAYOUTS' && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
          {payouts.length === 0 ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>No partner payout requests yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '0.85rem 1rem' }}>Payout ID & Date</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Partner</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Amount</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Method & Destination</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Status / UTR</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map(po => (
                    <tr key={po.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: '800' }}>{po.id}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{new Date(po.requestedAt).toLocaleString()}</div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: '800' }}>{po.partnerName}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{po.partnerPhone} • {po.partnerEmail}</div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: '900', color: '#006B70', fontSize: '0.95rem' }}>
                        ₹{(po.amount || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: '700' }}>{po.method}</div>
                        <div style={{ fontSize: '0.73rem', color: '#475569' }}>{po.destination}</div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem', borderRadius: '8px', fontWeight: '800', fontSize: '0.72rem',
                          backgroundColor: po.status === 'PAID' ? '#ECFDF5' : po.status === 'REJECTED' ? '#FEE2E2' : '#FEF3C7',
                          color: po.status === 'PAID' ? '#047857' : po.status === 'REJECTED' ? '#B91C1C' : '#B45309'
                        }}>
                          {po.status}
                        </span>
                        {po.utrNumber && <div style={{ fontSize: '0.71rem', color: '#64748B', marginTop: '0.2rem' }}>UTR: {po.utrNumber}</div>}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        {po.status === 'PENDING' ? (
                          <button
                            onClick={() => { setProcessingPayout(po); setUtrInput(''); setRemarksInput(''); }}
                            style={{ padding: '0.45rem 0.8rem', borderRadius: '8px', border: 'none', backgroundColor: '#059669', color: '#FFF', fontWeight: '800', fontSize: '0.76rem', cursor: 'pointer' }}
                          >
                            Settle / Reject
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: '#94A3B8' }}>Processed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: REFERRED ORDERS & COMMISSION SETTLEMENTS */}
      {subTab === 'REFERRED_ORDERS' && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
          {referredOrders.length === 0 ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>No referral partner orders booked yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '0.85rem 1rem' }}>Order & Patient</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Referral Partner</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Pricing Breakdown</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Order / Commission Status</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {referredOrders.map(ord => (
                    <tr key={ord.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: '800' }}>{ord.id} • {ord.patientName}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{ord.phone} • {ord.items}</div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: '700', color: '#006B70' }}>{ord.referredByPartnerName}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{ord.paymentMode}</div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div>Patient Paid: <strong>₹{ord.totalAmount}</strong> (Base: ₹{ord.medmargBaseTotal || 0})</div>
                        <div style={{ fontSize: '0.73rem', color: '#047857', fontWeight: '700' }}>
                          Partner Earning: ₹{ord.partnerEarning || 0} • MedMarg Net: ₹{ord.medmargNetCost || 0}
                        </div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: '800' }}>{ord.status}</div>
                        <span style={{
                          fontSize: '0.7rem', fontWeight: '800', padding: '0.15rem 0.45rem', borderRadius: '6px',
                          backgroundColor: ord.commissionStatus === 'CREDITED' || ord.commissionStatus === 'SETTLED_VIA_WALLET' ? '#ECFDF5' : ord.commissionStatus === 'REVERSED' ? '#FEE2E2' : '#FEF3C7',
                          color: ord.commissionStatus === 'CREDITED' || ord.commissionStatus === 'SETTLED_VIA_WALLET' ? '#047857' : ord.commissionStatus === 'REVERSED' ? '#B91C1C' : '#B45309'
                        }}>
                          {ord.commissionStatus}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        {ord.commissionStatus === 'PENDING_COLLECTION' && (
                          <button
                            onClick={() => handleManualUnlockCommission(ord.id)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                              padding: '0.4rem 0.72rem', borderRadius: '8px', border: 'none',
                              backgroundColor: '#059669', color: '#FFF', fontWeight: '800', fontSize: '0.74rem', cursor: 'pointer'
                            }}
                          >
                            <Unlock size={13} /> Unlock to Wallet
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* NEGOTIATE & APPROVE COMMERCIAL TERMS MODAL */}
      {editingPartner && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', maxWidth: '580px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '900' }}>Negotiate Commercial Terms — {editingPartner.name}</h3>
                <div style={{ fontSize: '0.76rem', color: '#64748B' }}>{editingPartner.email} • {editingPartner.phone}</div>
              </div>
              <button onClick={() => setEditingPartner(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveTerms} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Partner Status</label>
                  <select value={termsForm.status} onChange={e => setTermsForm({ ...termsForm, status: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontWeight: '700' }}>
                    <option value="APPROVED">APPROVED (Active Partner)</option>
                    <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Profession</label>
                  <input value={termsForm.profession} onChange={e => setTermsForm({ ...termsForm, profession: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Base Share Mode</label>
                  <select value={termsForm.commissionMode} onChange={e => setTermsForm({ ...termsForm, commissionMode: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontWeight: '700' }}>
                    <option value="PERCENTAGE">% of MedMarg Base Price</option>
                    <option value="FIXED_PER_ORDER">Fixed ₹ per Order</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>
                    {termsForm.commissionMode === 'PERCENTAGE' ? 'Agreed Share % (e.g., 20)' : 'Fixed Share ₹ per Order'}
                  </label>
                  <input type="number" min="0" step="0.5" value={termsForm.commissionValue} onChange={e => setTermsForm({ ...termsForm, commissionValue: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontWeight: '800', boxSizing: 'border-box' }} />
                </div>
              </div>

              {/* Price Markup Toggle & Case-by-Case Split */}
              <div style={{ padding: '0.95rem', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: '800', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={termsForm.allowPriceMarkup}
                    onChange={e => setTermsForm({ ...termsForm, allowPriceMarkup: e.target.checked })}
                  />
                  Allow Partner to Increase Patient Selling Price Above MedMarg Base Price
                </label>

                {termsForm.allowPriceMarkup && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.65rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', marginBottom: '0.25rem' }}>Partner's Share of Markup (%)</label>
                      <input type="number" min="0" max="100" value={termsForm.markupPartnerSharePercent} onChange={e => setTermsForm({ ...termsForm, markupPartnerSharePercent: e.target.value })} style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', marginBottom: '0.25rem' }}>Max Price Cap Rule</label>
                      <select value={termsForm.markupCapMode} onChange={e => setTermsForm({ ...termsForm, markupCapMode: e.target.value })} style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
                        <option value="MRP">Cap at Item MRP</option>
                        <option value="MAX_PERCENT">Max + % above Base</option>
                        <option value="MAX_AMOUNT">Max + ₹ above Base</option>
                        <option value="UNLIMITED">No Upper Cap</option>
                      </select>
                    </div>
                    {(termsForm.markupCapMode === 'MAX_PERCENT' || termsForm.markupCapMode === 'MAX_AMOUNT') && (
                      <div>
                        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', marginBottom: '0.25rem' }}>
                          {termsForm.markupCapMode === 'MAX_PERCENT' ? 'Max Markup %' : 'Max Markup ₹'}
                        </label>
                        <input type="number" min="0" value={termsForm.markupCapValue} onChange={e => setTermsForm({ ...termsForm, markupCapValue: e.target.value })} style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Live Example Math Box */}
              <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', backgroundColor: '#F0FDFA', border: '1px solid #99F6E4', fontSize: '0.78rem', color: '#134E4A' }}>
                <div style={{ fontWeight: '900', marginBottom: '0.25rem' }}>Live Settlement Preview (Example: MedMarg Base ₹1,000 → Partner Quotes ₹{previewQuoted})</div>
                <div>
                  Base Share: <strong>₹{previewBaseShare}</strong> + Markup Share ({termsForm.allowPriceMarkup ? `${termsForm.markupPartnerSharePercent}% of ₹${previewExtra}` : 'Disabled'}): <strong>₹{previewMarkupShare}</strong> = <strong>Partner Earns ₹{previewPartnerTotal}</strong> • <strong>MedMarg Nets ₹{previewMedmargNet}</strong>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Min Payout (₹)</label>
                  <input type="number" min="0" value={termsForm.minPayoutAmount} onChange={e => setTermsForm({ ...termsForm, minPayoutAmount: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Admin Negotiation Notes</label>
                  <input value={termsForm.notes} onChange={e => setTermsForm({ ...termsForm, notes: e.target.value })} placeholder="Optional agreed terms memo..." style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.3rem' }}>
                <button type="button" onClick={() => setEditingPartner(null)} style={{ padding: '0.62rem 1rem', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={savingTerms} style={{ padding: '0.62rem 1.25rem', borderRadius: '10px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>
                  {savingTerms ? 'Saving...' : 'Save Terms & Activate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE NEW REFERRAL PARTNER MODAL */}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', maxWidth: '560px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '900' }}>Onboard New Referral Partner</h3>
              <button onClick={() => setShowCreateModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <form onSubmit={handleCreatePartner} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                <input required placeholder="Full Name *" value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                <select value={createForm.profession} onChange={e => setCreateForm({ ...createForm, profession: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
                  {PROFESSIONS.map(pr => <option key={pr} value={pr}>{pr}</option>)}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                <input required type="email" placeholder="Email (for Google / Portal Login) *" value={createForm.email} onChange={e => setCreateForm({ ...createForm, email: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                <input required placeholder="10-digit Mobile Number *" value={createForm.phone} onChange={e => setCreateForm({ ...createForm, phone: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                <input placeholder="Initial Password (default: Partner@123)" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                <input placeholder="Clinic / Hospital / Organization" value={createForm.organization} onChange={e => setCreateForm({ ...createForm, organization: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: '800' }}>Base Share %</label>
                  <input type="number" min="0" max="80" value={createForm.commissionValue} onChange={e => setCreateForm({ ...createForm, commissionValue: e.target.value })} style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: '800' }}>Partner Markup Split %</label>
                  <input type="number" min="0" max="100" value={createForm.markupPartnerSharePercent} onChange={e => setCreateForm({ ...createForm, markupPartnerSharePercent: e.target.value })} style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: '800' }}>Cap Mode</label>
                  <select value={createForm.markupCapMode} onChange={e => setCreateForm({ ...createForm, markupCapMode: e.target.value })} style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
                    <option value="MRP">Up to MRP</option>
                    <option value="MAX_PERCENT">Max +%</option>
                    <option value="MAX_AMOUNT">Max +₹</option>
                    <option value="UNLIMITED">Unlimited</option>
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: '700' }}>
                <input type="checkbox" checked={createForm.allowPriceMarkup} onChange={e => setCreateForm({ ...createForm, allowPriceMarkup: e.target.checked })} />
                Allow this partner to set higher patient selling prices
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.4rem' }}>
                <button type="button" onClick={() => setShowCreateModal(false)} style={{ padding: '0.6rem 1rem', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={creating} style={{ padding: '0.6rem 1.2rem', borderRadius: '10px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>
                  {creating ? 'Creating...' : 'Create & Approve Partner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PROCESS PAYOUT MODAL */}
      {processingPayout && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', maxWidth: '460px', width: '100%', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900' }}>Settle Payout {processingPayout.id}</h3>
              <button onClick={() => setProcessingPayout(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', marginBottom: '0.9rem', fontSize: '0.83rem' }}>
              <div><strong>Partner:</strong> {processingPayout.partnerName}</div>
              <div><strong>Amount:</strong> <span style={{ color: '#006B70', fontWeight: '900' }}>₹{processingPayout.amount}</span></div>
              <div><strong>Destination ({processingPayout.method}):</strong> {processingPayout.destination}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <input placeholder="UTR / UPI Transaction Ref No. (required to mark Paid)" value={utrInput} onChange={e => setUtrInput(e.target.value)} style={{ padding: '0.62rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              <input placeholder="Remarks (optional)" value={remarksInput} onChange={e => setRemarksInput(e.target.value)} style={{ padding: '0.62rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.3rem' }}>
                <button disabled={savingPayout} onClick={() => handleProcessPayout('REJECT')} style={{ padding: '0.6rem 1rem', borderRadius: '10px', border: '1px solid #FECACA', backgroundColor: '#FEF2F2', color: '#B91C1C', fontWeight: '800', cursor: 'pointer' }}>Reject & Refund Wallet</button>
                <button disabled={savingPayout} onClick={() => handleProcessPayout('APPROVE_PAID')} style={{ padding: '0.6rem 1.15rem', borderRadius: '10px', border: 'none', backgroundColor: '#059669', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>Mark Paid</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
