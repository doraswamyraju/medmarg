import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  Truck,
  FlaskConical,
  FileText,
  Phone,
  MapPin,
  ShieldCheck,
  Search,
  RefreshCw,
  HeartHandshake
} from 'lucide-react';
import { API_BASE } from '../data/apiConfig';

const STEPS = [
  { key: 'BOOKED', label: 'Order Confirmed', desc: 'Your lab tests are registered with MedMarg' },
  { key: 'ASSIGNED', label: 'Phlebotomist Assigned', desc: 'A certified phlebotomist is assigned to your slot' },
  { key: 'EN_ROUTE', label: 'Phlebotomist En Route', desc: 'Heading to your doorstep for sample collection' },
  { key: 'COLLECTED', label: 'Sample Collected', desc: 'Sample sealed & secured in 2–8°C cold-chain' },
  { key: 'PROCESSING', label: 'Lab Processing', desc: 'Sample under clinical analysis at partner lab' },
  { key: 'REPORT_READY', label: 'Report Ready', desc: 'Digital diagnostic report ready for download' }
];

function getStepIndex(status) {
  const s = String(status || 'ASSIGNED').toUpperCase();
  if (s === 'BOOKED' || s === 'PENDING_DISPATCH') return 0;
  if (s === 'ASSIGNED') return 1;
  if (s === 'EN_ROUTE' || s === 'ENROUTE') return 2;
  if (s === 'COLLECTED' || s === 'SAMPLE_COLLECTED') return 3;
  if (s === 'PROCESSING' || s === 'IN_LAB') return 4;
  if (s === 'REPORT_READY' || s === 'COMPLETED' || s === 'DELIVERED') return 5;
  return 1;
}

export default function PublicOrderTrackingPage({ onNavigateHome, onNavigateLogin }) {
  const getInitialParams = () => {
    if (typeof window === 'undefined') return { orderId: '', code: '' };
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const trackIdx = pathParts.findIndex(p => p.toLowerCase() === 'track');
    const idFromPath = trackIdx >= 0 && pathParts[trackIdx + 1] ? decodeURIComponent(pathParts[trackIdx + 1]) : '';
    const sp = new URLSearchParams(window.location.search);
    return {
      orderId: idFromPath || sp.get('orderId') || '',
      code: sp.get('code') || ''
    };
  };

  const initial = getInitialParams();
  const [orderIdInput, setOrderIdInput] = useState(initial.orderId);
  const [codeInput, setCodeInput] = useState(initial.code);
  const [phoneLast4, setPhoneLast4] = useState('');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsPhoneVerify, setNeedsPhoneVerify] = useState(false);
  const [partnerManagedMsg, setPartnerManagedMsg] = useState('');

  const fetchOrder = useCallback(async (oid, codeVal, phoneVal) => {
    const cleanOid = String(oid || '').trim();
    if (!cleanOid) return;
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (codeVal) qs.set('code', codeVal);
      if (phoneVal) qs.set('phone', phoneVal);
      const res = await fetch(`${API_BASE}/api/v1/referral/track/${encodeURIComponent(cleanOid)}?${qs.toString()}`);
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        setOrder(data.order);
        setNeedsPhoneVerify(false);
        setPartnerManagedMsg('');
      } else {
        setOrder(null);
        setNeedsPhoneVerify(Boolean(data?.requiresVerification));
        if (data?.partnerManaged) {
          setPartnerManagedMsg(data.error || 'This order is managed directly by your healthcare provider.');
          setError('');
        } else {
          setPartnerManagedMsg('');
          setError(data?.error || 'Unable to find order details.');
        }
      }
    } catch (err) {
      setError('Unable to reach MedMarg tracking server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initial.orderId && initial.code) {
      fetchOrder(initial.orderId, initial.code, '');
    }
  }, [initial.orderId, initial.code, fetchOrder]);

  const handleManualLookup = (e) => {
    e.preventDefault();
    fetchOrder(orderIdInput, codeInput, phoneLast4);
  };

  const activeStepIdx = order ? getStepIndex(order.status) : 0;
  const isCancelled = order && String(order.status || '').toUpperCase() === 'CANCELLED';

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F8FAFC', fontFamily: 'Inter, system-ui, sans-serif', color: '#0F172A' }}>
      {/* Top Bar */}
      <header style={{ backgroundColor: '#FFFFFF', borderBottom: '1px solid #E2E8F0', padding: '0.9rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div onClick={onNavigateHome} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer' }}>
          <img src="/logo.png" alt="MedMarg" style={{ height: '30px', objectFit: 'contain' }} />
          <span style={{ fontWeight: '900', fontSize: '0.95rem', color: '#006B70' }}>Live Order Tracking</span>
        </div>
        <button onClick={onNavigateLogin} style={{ padding: '0.5rem 0.95rem', borderRadius: '9px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer' }}>
          Patient Login
        </button>
      </header>

      <main style={{ maxWidth: '720px', margin: '1.75rem auto', padding: '0 1rem 3rem' }}>
        {/* Lookup Box (shown when no order loaded yet or verification needed) */}
        {(!order || needsPhoneVerify) && (
          <form onSubmit={handleManualLookup} style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', border: '1px solid #E2E8F0', padding: '1.5rem', boxShadow: '0 4px 16px rgba(0,0,0,0.04)', marginBottom: '1.25rem' }}>
            <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.25rem', fontWeight: '900' }}>Track Your Diagnostic Order</h2>
            <p style={{ margin: '0 0 1rem', fontSize: '0.84rem', color: '#64748B' }}>
              Enter your Order ID and the last 4 digits of your registered mobile number (or open the tracking link shared with you).
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.7rem', marginBottom: '0.85rem' }}>
              <input required placeholder="Order ID (e.g. MM-RP-4521)" value={orderIdInput} onChange={e => setOrderIdInput(e.target.value)} style={{ padding: '0.7rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontWeight: '700' }} />
              <input placeholder="Last 4 digits of Phone (e.g. 3210)" value={phoneLast4} onChange={e => setPhoneLast4(e.target.value)} style={{ padding: '0.7rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontWeight: '700' }} />
            </div>
            {partnerManagedMsg && (
              <div style={{ padding: '0.9rem 1rem', borderRadius: '10px', backgroundColor: '#F0FDFA', border: '1px solid #99F6E4', color: '#134E4A', fontSize: '0.84rem', fontWeight: '700', marginBottom: '0.8rem' }}>
                <div style={{ fontWeight: '900', marginBottom: '0.2rem' }}>Managed by Your Healthcare Provider</div>
                <div>{partnerManagedMsg}</div>
              </div>
            )}
            {error && (
              <div style={{ padding: '0.7rem 0.9rem', borderRadius: '9px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '0.82rem', fontWeight: '700', marginBottom: '0.8rem' }}>
                {error}
              </div>
            )}
            <button type="submit" disabled={loading} style={{ width: '100%', padding: '0.78rem', borderRadius: '11px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '900', fontSize: '0.9rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}>
              <Search size={16} />
              {loading ? 'Checking Order...' : 'Track Live Order'}
            </button>
          </form>
        )}

        {/* Order Tracking Details */}
        {order && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {/* Status Hero */}
            <div style={{ background: isCancelled ? 'linear-gradient(135deg, #7F1D1D, #B91C1C)' : 'linear-gradient(135deg, #004D40, #006B70)', borderRadius: '18px', padding: '1.5rem', color: '#FFFFFF' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: '800', letterSpacing: '0.08em', backgroundColor: 'rgba(255,255,255,0.18)', padding: '0.2rem 0.55rem', borderRadius: '6px' }}>
                    ORDER #{order.id}
                  </span>
                  <h1 style={{ margin: '0.5rem 0 0.2rem', fontSize: '1.45rem', fontWeight: '900' }}>{order.patientName}</h1>
                  <div style={{ fontSize: '0.83rem', color: '#CCFBF1' }}>
                    Slot: {order.date} • {order.slot}
                  </div>
                </div>
                <button onClick={() => fetchOrder(order.id, codeInput, phoneLast4)} style={{ padding: '0.45rem 0.8rem', borderRadius: '9px', border: '1px solid rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.12)', color: '#FFF', fontWeight: '700', fontSize: '0.78rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <RefreshCw size={13} /> Refresh
                </button>
              </div>

              {order.referredByPartnerName && (
                <div style={{ marginTop: '0.9rem', padding: '0.55rem 0.8rem', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.14)', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <HeartHandshake size={14} color="#FDE047" />
                  Referred by: <strong>{order.referredByPartnerName}</strong> {order.referredByPartnerProfession ? `(${order.referredByPartnerProfession})` : ''}
                </div>
              )}
            </div>

            {/* Live Timeline */}
            {!isCancelled && (
              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.35rem' }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: '900' }}>Live Collection & Lab Progress</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {STEPS.map((st, idx) => {
                    const done = idx <= activeStepIdx;
                    const current = idx === activeStepIdx;
                    return (
                      <div key={st.key} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.8rem' }}>
                        <div style={{
                          width: '26px', height: '26px', borderRadius: '50%', flexShrink: 0,
                          backgroundColor: done ? '#006B70' : '#E2E8F0',
                          color: done ? '#FFFFFF' : '#94A3B8',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '0.74rem'
                        }}>
                          {done ? '✓' : idx + 1}
                        </div>
                        <div>
                          <div style={{ fontWeight: current ? '900' : '800', color: done ? '#0F172A' : '#94A3B8', fontSize: '0.88rem' }}>
                            {st.label} {current && <span style={{ fontSize: '0.7rem', backgroundColor: '#FEF3C7', color: '#B45309', padding: '0.1rem 0.45rem', borderRadius: '6px', marginLeft: '0.4rem' }}>CURRENT</span>}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#64748B' }}>{st.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Phlebotomist & OTP Card */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.9rem' }}>
              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.2rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748B', textTransform: 'uppercase' }}>Assigned Phlebotomist</div>
                <div style={{ fontWeight: '900', fontSize: '0.95rem', marginTop: '0.3rem' }}>{order.phleboName}</div>
                {order.phleboPhone && (
                  <div style={{ fontSize: '0.82rem', color: '#006B70', fontWeight: '700', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Phone size={13} /> {order.phleboPhone}
                  </div>
                )}
                <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#006B70', marginTop: '0.45rem' }}>
                  {order.pickupType === 'HOSPITAL_PICKUP'
                    ? `Hospital Pickup${order.hospitalDetails?.hospitalName ? ` — ${order.hospitalDetails.hospitalName}` : ''}${order.hospitalDetails?.wardBed ? ` (${order.hospitalDetails.wardBed})` : ''}`
                    : order.pickupType === 'CLINIC_PICKUP' ? 'Partner Clinic Pickup' : 'Home Sample Collection'}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.2rem', display: 'flex', alignItems: 'flex-start', gap: '0.35rem' }}>
                  <MapPin size={13} style={{ marginTop: '2px', flexShrink: 0 }} /> {order.address || order.city}
                </div>
              </div>

              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.2rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748B', textTransform: 'uppercase' }}>Sample Handover OTP</div>
                  <div style={{ fontSize: '1.8rem', fontWeight: '900', letterSpacing: '0.2em', color: '#006B70', marginTop: '0.2rem' }}>
                    {order.handoverOtp || '----'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748B' }}>Share this OTP with the phlebotomist during sample collection.</div>
                </div>
              </div>
            </div>

            {/* Tests & Billing Summary (Strictly Patient-Facing Price Only!) */}
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: '900' }}>Booked Tests & Summary</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.9rem' }}>
                {(order.items || []).map((it, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', paddingBottom: '0.45rem', borderBottom: '1px solid #F1F5F9' }}>
                    <div>
                      <div style={{ fontWeight: '700' }}>{it.name}</div>
                      {it.fasting && it.fasting !== 'NO' && (
                        <div style={{ fontSize: '0.72rem', color: '#D97706', fontWeight: '700' }}>Fasting: {it.fasting}</div>
                      )}
                    </div>
                    {it.price !== null && it.price !== undefined && (
                      <div style={{ fontWeight: '800' }}>₹{it.price}</div>
                    )}
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '900', fontSize: '1rem' }}>
                <span>Total Amount ({order.paymentStatus === 'PAID' ? 'Paid' : order.paymentMode})</span>
                <span style={{ color: '#006B70' }}>₹{order.totalAmount}</span>
              </div>

              {order.reportUrl && (
                <a
                  href={order.reportUrl.startsWith('http') ? order.reportUrl : `${API_BASE}${order.reportUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ marginTop: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.7rem 1.15rem', borderRadius: '10px', backgroundColor: '#059669', color: '#FFF', fontWeight: '800', fontSize: '0.85rem', textDecoration: 'none' }}
                >
                  <FileText size={16} /> Download Digital Lab Report (PDF)
                </a>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
