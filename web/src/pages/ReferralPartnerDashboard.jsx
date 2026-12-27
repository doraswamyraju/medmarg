import React, { useState, useEffect, useCallback } from 'react';
import {
  HeartHandshake,
  Search,
  FlaskConical,
  Users,
  Wallet,
  ClipboardList,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  LogOut,
  Send,
  ShoppingCart,
  UserPlus,
  X,
  MapPin,
  Crosshair,
  Building2,
  Home,
  Lock,
  FileText,
  BookmarkPlus
} from 'lucide-react';
import { API_BASE } from '../data/apiConfig';

const ACCESS_MODES = [
  {
    value: 'FULL_PORTAL_ACCESS',
    short: 'Full MedMarg Access',
    desc: 'Patient can sign into MedMarg App/Web, track orders & view reports (shared with both).'
  },
  {
    value: 'TRACKING_LINK_ONLY',
    short: 'Tracking Link Only',
    desc: 'No MedMarg login account. Patient can only track & download report via shared public link.'
  },
  {
    value: 'PARTNER_ONLY',
    short: 'No Patient Access (Partner Only)',
    desc: 'Strictly private. No login, no tracking link, no patient SMS/email — reports come only to you.'
  }
];

function accessBadgeStyle(mode) {
  if (mode === 'PARTNER_ONLY') return { bg: '#FEF2F2', color: '#B91C1C', label: 'Partner Only (Private)' };
  if (mode === 'TRACKING_LINK_ONLY') return { bg: '#FEF3C7', color: '#B45309', label: 'Tracking Link Only' };
  return { bg: '#ECFDF5', color: '#047857', label: 'Full MedMarg Access' };
}

export default function ReferralPartnerDashboard({ user, onSwitchRole, onLogout }) {
  const [activeTab, setActiveTab] = useState('SEARCH_BOOK'); // OVERVIEW | SEARCH_BOOK | PATIENTS | ORDERS | WALLET
  const [partner, setPartner] = useState(null);
  const [stats, setStats] = useState({});
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [toast, setToast] = useState('');

  // Catalog Search & Quote Cart
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogType, setCatalogType] = useState('ALL');
  const [catalogItems, setCatalogItems] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [cart, setCart] = useState([]); // [{ ...item, patientPrice }]

  // Patients
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [showOnboardModal, setShowOnboardModal] = useState(false);
  const [onboardForm, setOnboardForm] = useState({
    name: '', phone: '', email: '', age: '32', gender: 'Male', city: 'Tirupati', address: '', pincode: '517501',
    patientAccessMode: 'FULL_PORTAL_ACCESS'
  });
  const [onboarding, setOnboarding] = useState(false);

  // Booking Options (Pickup Type, Hospital Details, Exact Location & Patient Access Mode)
  const [bookingSlot, setBookingSlot] = useState('07:30 AM - 08:30 AM');
  const [bookingDate, setBookingDate] = useState('Today');
  const [pickupType, setPickupType] = useState('HOME_PICKUP'); // HOME_PICKUP | HOSPITAL_PICKUP | CLINIC_PICKUP
  const [bookingAddress, setBookingAddress] = useState('');
  const [bookingLandmark, setBookingLandmark] = useState('');
  const [bookingPincode, setBookingPincode] = useState('517501');
  const [hospitalName, setHospitalName] = useState('');
  const [wardBed, setWardBed] = useState('');
  const [attendantContact, setAttendantContact] = useState('');
  const [pickupMapLink, setPickupMapLink] = useState('');
  const [pickupLat, setPickupLat] = useState(null);
  const [pickupLng, setPickupLng] = useState(null);
  const [detectingGps, setDetectingGps] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [orderAccessMode, setOrderAccessMode] = useState('FULL_PORTAL_ACCESS');
  const [paymentMode, setPaymentMode] = useState('DOORSTEP_QR'); // DOORSTEP_QR | PARTNER_WALLET | ONLINE_LINK
  const [bookingNotes, setBookingNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [bookedOrderModal, setBookedOrderModal] = useState(null);

  // Orders & Ledger
  const [orders, setOrders] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [payouts, setPayouts] = useState([]);

  // Payout Request & Bank Details
  const [payoutForm, setPayoutForm] = useState({
    amount: '',
    method: 'UPI',
    upiId: '',
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: ''
  });
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [savingPayoutDetails, setSavingPayoutDetails] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const queryParams = `partnerId=${encodeURIComponent(user?.id || '')}&email=${encodeURIComponent(user?.email || '')}&phone=${encodeURIComponent(user?.phone || '')}`;

  const loadAllPartnerData = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const [profRes, patRes, ordRes, ledRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/referral/profile?${queryParams}`),
        fetch(`${API_BASE}/api/v1/referral/patients?${queryParams}`),
        fetch(`${API_BASE}/api/v1/referral/orders?${queryParams}`),
        fetch(`${API_BASE}/api/v1/referral/ledger?${queryParams}`)
      ]);

      const [profData, patData, ordData, ledData] = await Promise.all([
        profRes.json().catch(() => null),
        patRes.json().catch(() => null),
        ordRes.json().catch(() => null),
        ledRes.json().catch(() => null)
      ]);

      if (profData?.success && profData.partner) {
        setPartner(profData.partner);
        setStats(profData.stats || {});
        const pd = profData.partner.payoutDetails || {};
        setPayoutForm(prev => ({
          ...prev,
          method: pd.method || 'UPI',
          upiId: pd.upiId || '',
          accountHolderName: pd.accountHolderName || profData.partner.name || '',
          bankName: pd.bankName || '',
          accountNumber: pd.accountNumber || '',
          ifscCode: pd.ifscCode || ''
        }));
      }
      if (patData?.success) {
        setPatients(patData.patients || []);
        if (!selectedPatientId && patData.patients?.length > 0) {
          setSelectedPatientId(patData.patients[0].id);
          setBookingAddress(patData.patients[0].address || '');
          setBookingPincode(patData.patients[0].pincode || '517501');
          setOrderAccessMode(patData.patients[0].patientAccessMode || 'FULL_PORTAL_ACCESS');
        }
      }
      if (ordData?.success) setOrders(ordData.orders || []);
      if (ledData?.success) {
        setLedger(ledData.ledger || []);
        setPayouts(ledData.payouts || []);
      }
    } catch (err) {
      console.error('Error loading Referral Partner console:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, [queryParams, selectedPatientId]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/catalog?${queryParams}&type=${encodeURIComponent(catalogType)}&search=${encodeURIComponent(catalogSearch)}`);
      const data = await res.json();
      if (data?.success) {
        setCatalogItems(data.items || []);
      }
    } catch (err) {
      console.error('Catalog search failed:', err);
    } finally {
      setCatalogLoading(false);
    }
  }, [queryParams, catalogType, catalogSearch]);

  useEffect(() => {
    loadAllPartnerData();
  }, [loadAllPartnerData]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadCatalog();
    }, 200);
    return () => clearTimeout(t);
  }, [loadCatalog]);

  const terms = partner?.commercialTerms || {
    commissionMode: 'PERCENTAGE',
    commissionValue: 20,
    allowPriceMarkup: true,
    markupPartnerSharePercent: 100,
    markupCapMode: 'MRP',
    markupCapValue: 30,
    minPayoutAmount: 500
  };
  const wallet = partner?.wallet || {
    pendingBalance: 0,
    availableBalance: 0,
    lockedForPayout: 0,
    totalEarned: 0,
    totalWithdrawn: 0,
    totalSpentOnOrders: 0
  };

  // Cart Operations
  const addToCart = (item) => {
    if (cart.some(c => c.id === item.id)) return;
    setCart(prev => [...prev, { ...item, patientPrice: item.basePrice }]);
  };

  const removeFromCart = (id) => {
    setCart(prev => prev.filter(c => c.id !== id));
  };

  const updateCartItemPrice = (id, rawVal) => {
    setCart(prev => prev.map(c => {
      if (c.id !== id) return c;
      const num = Number(rawVal);
      if (!Number.isFinite(num)) return { ...c, patientPrice: c.basePrice };
      return { ...c, patientPrice: num };
    }));
  };

  // Live Cart Financials
  const baseTotal = cart.reduce((s, i) => s + (Number(i.basePrice) || 0), 0);
  const patientTotal = cart.reduce((s, i) => s + Math.max(Number(i.basePrice) || 0, Number(i.patientPrice) || 0), 0);
  const extraMarkup = Math.max(0, patientTotal - baseTotal);
  const baseShare = terms.commissionMode === 'FIXED_PER_ORDER'
    ? Math.min(baseTotal, Math.round(Number(terms.commissionValue) || 0))
    : Math.round(baseTotal * ((Number(terms.commissionValue) || 0) / 100));
  const partnerMarkupShare = terms.allowPriceMarkup
    ? Math.round(extraMarkup * ((Number(terms.markupPartnerSharePercent) || 0) / 100))
    : 0;
  const estimatedPartnerEarning = baseShare + partnerMarkupShare;
  const medmargNetCost = Math.max(0, patientTotal - estimatedPartnerEarning);
  const hasOverCapItem = cart.some(i => terms.allowPriceMarkup && Number(i.patientPrice) > Number(i.maxAllowedPrice));
  const hasBelowBaseItem = cart.some(i => Number(i.patientPrice) < Number(i.basePrice));

  const selectedPatient = patients.find(p => p.id === selectedPatientId) || null;

  const handleOnboardPatient = async (e) => {
    e.preventDefault();
    setOnboarding(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/patients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          partnerEmail: partner?.email || user?.email,
          ...onboardForm
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowOnboardModal(false);
        setOnboardForm({ name: '', phone: '', email: '', age: '32', gender: 'Male', city: 'Tirupati', address: '', pincode: '517501', patientAccessMode: 'FULL_PORTAL_ACCESS' });
        showToast(`✅ ${data.message}`);
        await loadAllPartnerData();
        if (data.patient?.id) {
          setSelectedPatientId(data.patient.id);
          setBookingAddress(data.patient.address || '');
          setBookingPincode(data.patient.pincode || '517501');
          setOrderAccessMode(data.patient.patientAccessMode || 'FULL_PORTAL_ACCESS');
        }
      } else {
        alert(data?.error || 'Could not onboard patient.');
      }
    } catch (err) {
      alert('Network error while onboarding patient.');
    } finally {
      setOnboarding(false);
    }
  };

  const handleDetectGpsLocation = () => {
    if (!navigator.geolocation) {
      alert('GPS location is not supported by this browser. Please paste a Google Maps link instead.');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPickupLat(lat);
        setPickupLng(lng);
        setPickupMapLink(`https://maps.google.com/?q=${lat},${lng}`);
        setDetectingGps(false);
        showToast(`📍 GPS location captured (${lat}, ${lng})`);
      },
      (err) => {
        setDetectingGps(false);
        alert(`Could not detect GPS location (${err.message}). You can paste a Google Maps pin link manually.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveCurrentPickupLocation = async () => {
    if (!bookingAddress.trim() && !pickupMapLink.trim()) {
      alert('Please enter an address or capture/paste a Google Maps link first.');
      return;
    }
    const defaultLabel = pickupType === 'HOSPITAL_PICKUP' ? (hospitalName || 'Hospital Pickup') : (pickupType === 'CLINIC_PICKUP' ? `${partner?.name || 'My'} Clinic` : 'Saved Location');
    const label = window.prompt('Save this pickup location as (e.g., My Clinic / Apollo Hospital):', defaultLabel);
    if (!label || !label.trim()) return;

    setSavingLocation(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          email: partner?.email || user?.email,
          label: label.trim(),
          pickupType,
          hospitalName,
          address: bookingAddress,
          landmark: bookingLandmark,
          pincode: bookingPincode,
          lat: pickupLat,
          lng: pickupLng,
          mapLink: pickupMapLink
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`📍 ${data.message}`);
        await loadAllPartnerData();
      } else {
        alert(data?.error || 'Could not save location.');
      }
    } catch (err) {
      alert('Network error while saving location.');
    } finally {
      setSavingLocation(false);
    }
  };

  const applySavedLocation = (locId) => {
    const loc = (partner?.savedLocations || []).find(l => l.id === locId);
    if (!loc) return;
    setPickupType(loc.pickupType || 'CLINIC_PICKUP');
    if (loc.hospitalName) setHospitalName(loc.hospitalName);
    setBookingAddress(loc.address || '');
    setBookingLandmark(loc.landmark || '');
    setBookingPincode(loc.pincode || '517501');
    setPickupLat(loc.lat || null);
    setPickupLng(loc.lng || null);
    setPickupMapLink(loc.mapLink || '');
  };

  const handleChangePatientAccess = async (patientId, nextMode) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/patients/${encodeURIComponent(patientId)}/access`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          partnerEmail: partner?.email || user?.email,
          patientAccessMode: nextMode
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`✅ ${data.message}`);
        await loadAllPartnerData();
      } else {
        alert(data?.error || 'Failed to update access mode.');
      }
    } catch (err) {
      alert('Network error.');
    }
  };

  const handleChangeOrderAccess = async (orderId, nextMode) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/orders/${encodeURIComponent(orderId)}/access`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          partnerEmail: partner?.email || user?.email,
          patientAccessMode: nextMode
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`✅ ${data.message}`);
        await loadAllPartnerData();
      } else {
        alert(data?.error || 'Failed to update order access mode.');
      }
    } catch (err) {
      alert('Network error.');
    }
  };

  const getPartnerReportUrl = (ord) => {
    const raw = ord.reportPdfUrl || ord.driveReport || ord.reportUrl || '';
    if (!raw) return '';
    const full = raw.startsWith('http') ? raw : `${API_BASE}${raw}`;
    if (full.includes('/api/v1/reports/') && !full.includes('partnerId=')) {
      const sep = full.includes('?') ? '&' : '?';
      return `${full}${sep}partnerId=${encodeURIComponent(partner?.id || user?.id || '')}`;
    }
    return full;
  };

  const handleBookOrder = async () => {
    if (!selectedPatient) {
      alert('Please select an onboarded patient or click "+ Onboard Patient" first.');
      return;
    }
    if (cart.length === 0) {
      alert('Please add at least one test, profile, or health package to the quote cart.');
      return;
    }
    if (hasOverCapItem) {
      alert('One or more items exceed your Admin-approved maximum price cap. Please lower the highlighted price.');
      return;
    }
    if (hasBelowBaseItem) {
      alert('Patient price cannot be lower than MedMarg base price.');
      return;
    }
    if (paymentMode === 'PARTNER_WALLET' && (wallet.availableBalance || 0) < medmargNetCost) {
      alert(`Insufficient Available Wallet Balance (₹${wallet.availableBalance}). MedMarg net settlement cost is ₹${medmargNetCost}. Choose Doorstep Collection or Online Link instead.`);
      return;
    }

    if (pickupType === 'HOSPITAL_PICKUP' && !hospitalName.trim()) {
      alert('Please enter the Hospital Name for Hospital Sample Pickup.');
      return;
    }
    if (!bookingAddress.trim() && !pickupMapLink.trim() && !hospitalName.trim()) {
      alert('Please enter a pickup address or detect/paste a GPS Maps link.');
      return;
    }

    setSubmittingOrder(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          partnerEmail: partner?.email || user?.email,
          patientId: selectedPatient.id,
          patientName: selectedPatient.name,
          patientPhone: selectedPatient.phone,
          patientEmail: selectedPatient.email || '',
          address: bookingAddress || selectedPatient.address || 'Tirupati, AP',
          landmark: bookingLandmark,
          city: selectedPatient.city || 'Tirupati',
          pincode: bookingPincode || selectedPatient.pincode || '517501',
          scheduledDate: bookingDate,
          slot: bookingSlot,
          paymentMode,
          patientAccessMode: orderAccessMode,
          pickupType,
          hospitalDetails: pickupType === 'HOSPITAL_PICKUP' ? {
            hospitalName: hospitalName.trim(),
            wardBed: wardBed.trim(),
            attendantContact: attendantContact.trim()
          } : null,
          pickupLocation: {
            address: bookingAddress.trim(),
            landmark: bookingLandmark.trim(),
            lat: pickupLat,
            lng: pickupLng,
            mapLink: pickupMapLink.trim()
          },
          notes: bookingNotes,
          items: cart.map(i => ({
            id: i.id,
            code: i.code,
            name: i.name,
            itemType: i.itemType,
            sampleType: i.sampleType,
            fasting: i.fasting,
            mrp: i.mrp,
            basePrice: i.basePrice,
            patientPrice: terms.allowPriceMarkup ? Number(i.patientPrice) : Number(i.basePrice)
          }))
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCart([]);
        setBookingNotes('');
        setBookedOrderModal(data.order);
        showToast(`✅ ${data.message}`);
        await loadAllPartnerData();
      } else {
        alert(`⚠️ ${data?.error || 'Could not place referred order.'}`);
      }
    } catch (err) {
      alert('Network error while booking order.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSavePayoutDetails = async (e) => {
    e.preventDefault();
    setSavingPayoutDetails(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/payout-details`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          email: partner?.email || user?.email,
          ...payoutForm
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ Payout bank / UPI details saved.');
        await loadAllPartnerData();
      } else {
        alert(data?.error || 'Failed to save payout details.');
      }
    } catch (err) {
      alert('Network error.');
    } finally {
      setSavingPayoutDetails(false);
    }
  };

  const handleRequestPayout = async (e) => {
    e.preventDefault();
    setRequestingPayout(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/referral/payouts/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner?.id || user?.id,
          email: partner?.email || user?.email,
          ...payoutForm,
          amount: Number(payoutForm.amount)
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPayoutForm(prev => ({ ...prev, amount: '' }));
        showToast(`✅ ${data.message}`);
        await loadAllPartnerData();
      } else {
        alert(`⚠️ ${data?.error || 'Failed to request payout.'}`);
      }
    } catch (err) {
      alert('Network error while requesting payout.');
    } finally {
      setRequestingPayout(false);
    }
  };

  const copyText = (text, label = 'Copied') => {
    try {
      navigator.clipboard.writeText(text);
      showToast(`📋 ${label}`);
    } catch (e) {
      alert(text);
    }
  };

  const buildLocalTrackingUrl = (ord) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://medmarg.com';
    return `${origin}/track/${ord.id}${ord.trackingCode ? `?code=${ord.trackingCode}` : ''}`;
  };

  const shareOrderOnWhatsApp = (ord) => {
    const link = buildLocalTrackingUrl(ord);
    const phoneClean = String(ord.phone || '').replace(/[^0-9]/g, '');
    const waPhone = phoneClean.length === 10 ? `91${phoneClean}` : phoneClean;
    const msg = `Hello ${ord.patientName}, your diagnostic lab order (${ord.id}) for ${ord.items} has been booked via ${partner?.name || 'MedMarg Referral Partner'}.\n\nAmount: ₹${ord.totalAmount}\nSlot: ${ord.date} (${ord.slot})\nTrack live phlebotomist status & download reports here:\n${link}`;
    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const referralShareLink = typeof window !== 'undefined'
    ? `${window.location.origin}/?ref=${partner?.referralCode || ''}`
    : `https://medmarg.com/?ref=${partner?.referralCode || ''}`;

  const navItems = [
    { key: 'SEARCH_BOOK', label: 'Search Tests & Book', icon: FlaskConical, badge: cart.length > 0 ? `${cart.length} in Quote` : null },
    { key: 'PATIENTS', label: 'My Patients', icon: Users, badge: `${patients.length}` },
    { key: 'ORDERS', label: 'Referred Orders', icon: ClipboardList, badge: `${orders.length}` },
    { key: 'WALLET', label: 'Earnings & Payouts', icon: Wallet, badge: `₹${(wallet.availableBalance || 0).toLocaleString()}` },
    { key: 'OVERVIEW', label: 'My Terms & Referral Link', icon: HeartHandshake }
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#F8FAFC', color: '#0F172A', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* SIDEBAR */}
      <aside style={{
        width: '265px',
        backgroundColor: '#0F172A',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        position: 'sticky',
        top: 0,
        height: '100vh',
        flexShrink: 0
      }}>
        <div style={{ padding: '1.25rem', borderBottom: '1px solid #1E293B', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', padding: '4px 8px', borderRadius: '10px', display: 'flex', alignItems: 'center' }}>
            <img src="/logo.png" alt="MedMarg" style={{ height: '26px', objectFit: 'contain' }} />
          </div>
          <div>
            <span style={{ fontSize: '0.67rem', backgroundColor: '#14B8A6', color: '#042F2E', padding: '0.14rem 0.45rem', borderRadius: '4px', fontWeight: '900', display: 'inline-block' }}>
              REFERRAL PARTNER
            </span>
            <div style={{ fontSize: '0.78rem', color: '#CBD5E1', fontWeight: '700', marginTop: '0.15rem' }}>
              Lab Referral Console
            </div>
          </div>
        </div>

        {/* Live Wallet Mini-Card */}
        <div style={{ margin: '0.9rem 0.85rem 0.3rem', padding: '0.85rem', borderRadius: '12px', background: 'linear-gradient(135deg, #006B70 0%, #0D9488 100%)' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: '800', color: '#CCFBF1', textTransform: 'uppercase' }}>Available Wallet Balance</div>
          <div style={{ fontSize: '1.45rem', fontWeight: '900', color: '#FFFFFF', marginTop: '0.15rem' }}>
            ₹{(wallet.availableBalance || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#FEF08A', fontWeight: '700', marginTop: '0.2rem' }}>
            Pending: ₹{(wallet.pendingBalance || 0).toLocaleString()}
          </div>
        </div>

        <nav style={{ flex: 1, padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', overflowY: 'auto' }}>
          {navItems.map(item => {
            const IconComp = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                  padding: '0.75rem 0.9rem', borderRadius: '11px', border: 'none', cursor: 'pointer',
                  backgroundColor: active ? '#006B70' : 'transparent',
                  color: active ? '#FFFFFF' : '#CBD5E1',
                  fontWeight: active ? '800' : '600', fontSize: '0.84rem', textAlign: 'left', width: '100%'
                }}
              >
                <IconComp size={18} color={active ? '#FDE047' : '#94A3B8'} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge && (
                  <span style={{ fontSize: '0.68rem', padding: '0.12rem 0.42rem', borderRadius: '6px', backgroundColor: active ? 'rgba(255,255,255,0.22)' : '#1E293B', color: '#FFF', fontWeight: '800' }}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div style={{ padding: '1rem', borderTop: '1px solid #1E293B' }}>
          <div style={{ fontSize: '0.84rem', fontWeight: '800', color: '#FFFFFF' }}>{partner?.name || user?.name}</div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.1rem' }}>{partner?.profession || 'Healthcare Professional'}</div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.65rem' }}>
            <button onClick={loadAllPartnerData} style={{ flex: 1, padding: '0.45rem', borderRadius: '8px', border: '1px solid #334155', backgroundColor: '#1E293B', color: '#E2E8F0', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem' }}>
              <RefreshCw size={13} /> Sync
            </button>
            <button onClick={onLogout || onSwitchRole} style={{ flex: 1, padding: '0.45rem', borderRadius: '8px', border: 'none', backgroundColor: '#EF4444', color: '#FFF', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem' }}>
              <LogOut size={13} /> Logout
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main style={{ flex: 1, padding: '1.5rem 2rem', overflowY: 'auto' }}>
        {toast && (
          <div style={{ marginBottom: '1rem', padding: '0.85rem 1.1rem', borderRadius: '12px', backgroundColor: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46', fontWeight: '700', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{toast}</span>
            <button onClick={() => setToast('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46' }}><X size={16} /></button>
          </div>
        )}

        {partner && partner.status !== 'APPROVED' && (
          <div style={{ marginBottom: '1rem', padding: '1rem 1.25rem', borderRadius: '12px', backgroundColor: '#FEF3C7', border: '1px solid #F59E0B', color: '#92400E', fontWeight: '700', fontSize: '0.86rem' }}>
            Your Referral Partner status is currently <strong>{partner.status}</strong>. Once MedMarg Admin finalizes your profit-sharing terms and approves your account, booking and onboarding will be enabled.
          </div>
        )}

        {/* TAB 1: SEARCH TESTS, CUSTOM PRICING & BOOK ORDER */}
        {activeTab === 'SEARCH_BOOK' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(320px, 1fr)', gap: '1.25rem', alignItems: 'start' }}>
            {/* LEFT: LIVE CATALOG SEARCH */}
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
              <div style={{ padding: '1.15rem 1.25rem', borderBottom: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.8rem' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '900' }}>Search Live Tests, Profiles & Packages</h2>
                    <div style={{ fontSize: '0.77rem', color: '#64748B', marginTop: '0.15rem' }}>
                      Your Terms: <strong>{terms.commissionMode === 'FIXED_PER_ORDER' ? `₹${terms.commissionValue}/order` : `${terms.commissionValue}% Share`}</strong> • Markup: <strong>{terms.allowPriceMarkup ? `Allowed (${terms.markupPartnerSharePercent}% yours, Cap: ${terms.markupCapMode})` : 'Fixed MedMarg Price'}</strong>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', flex: '1 1 220px' }}>
                    <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={e => setCatalogSearch(e.target.value)}
                      placeholder="Search CBC, Thyroid, HbA1c, Aarogyam, Lipid, Vitamin D..."
                      style={{ width: '100%', padding: '0.62rem 0.9rem 0.62rem 2.3rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    {['ALL', 'TEST', 'PROFILE', 'PACKAGE'].map(t => (
                      <button
                        key={t}
                        onClick={() => setCatalogType(t)}
                        style={{
                          padding: '0.5rem 0.78rem', borderRadius: '9px', border: '1px solid #CBD5E1', cursor: 'pointer',
                          backgroundColor: catalogType === t ? '#006B70' : '#F8FAFC',
                          color: catalogType === t ? '#FFFFFF' : '#475569', fontWeight: '800', fontSize: '0.75rem'
                        }}
                      >
                        {t === 'ALL' ? 'All' : t === 'TEST' ? 'Tests' : t === 'PROFILE' ? 'Profiles' : 'Packages'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ maxHeight: '640px', overflowY: 'auto' }}>
                {catalogLoading ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>Searching live MedMarg catalog...</div>
                ) : catalogItems.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>No matching tests or packages found.</div>
                ) : (
                  catalogItems.map(item => {
                    const inCart = cart.some(c => c.id === item.id);
                    return (
                      <div key={`${item.itemType}_${item.id}`} style={{ padding: '0.85rem 1.2rem', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.66rem', fontWeight: '900', padding: '0.12rem 0.4rem', borderRadius: '5px', backgroundColor: item.itemType === 'PACKAGE' ? '#FEF3C7' : item.itemType === 'PROFILE' ? '#F3E8FF' : '#E0F2FE', color: item.itemType === 'PACKAGE' ? '#B45309' : item.itemType === 'PROFILE' ? '#6B21A8' : '#0369A1' }}>
                              {item.itemType}
                            </span>
                            <span style={{ fontWeight: '800', fontSize: '0.86rem', color: '#0F172A' }}>{item.name}</span>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '0.2rem' }}>
                            Code: {item.code} • Sample: {item.sampleType} • Fasting: {item.fasting} • TAT: {item.tatHours}
                          </div>
                          <div style={{ fontSize: '0.75rem', marginTop: '0.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                            <span>MRP: <strong style={{ textDecoration: 'line-through', color: '#94A3B8' }}>₹{item.mrp}</strong></span>
                            <span>MedMarg Base: <strong>₹{item.basePrice}</strong></span>
                            <span style={{ color: '#047857', fontWeight: '800' }}>Your Base Share: ₹{item.partnerBaseShare}</span>
                            {terms.allowPriceMarkup && <span style={{ color: '#7C3AED', fontWeight: '700' }}>Max Allowed: ₹{item.maxAllowedPrice}</span>}
                          </div>
                        </div>

                        <button
                          onClick={() => inCart ? removeFromCart(item.id) : addToCart(item)}
                          style={{
                            padding: '0.48rem 0.85rem', borderRadius: '9px', border: 'none', cursor: 'pointer', flexShrink: 0,
                            backgroundColor: inCart ? '#FEE2E2' : '#006B70',
                            color: inCart ? '#B91C1C' : '#FFFFFF', fontWeight: '800', fontSize: '0.77rem'
                          }}
                        >
                          {inCart ? 'Remove' : '+ Add'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT: QUOTE BUILDER, PATIENT SELECTOR & CHECKOUT */}
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <ShoppingCart size={18} color="#006B70" />
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900' }}>Patient Order & Pricing ({cart.length})</h3>
                </div>
                <button
                  onClick={() => setShowOnboardModal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.4rem 0.7rem', borderRadius: '8px', border: '1px solid #006B70', backgroundColor: '#F0FDFA', color: '#006B70', fontWeight: '800', fontSize: '0.75rem', cursor: 'pointer' }}
                >
                  <UserPlus size={13} /> Onboard Patient
                </button>
              </div>

              {/* Select Onboarded Patient */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.3rem' }}>Select Onboarded Patient *</label>
                <select
                  value={selectedPatientId}
                  onChange={e => {
                    const pid = e.target.value;
                    setSelectedPatientId(pid);
                    const p = patients.find(x => x.id === pid);
                    if (p) {
                      if (pickupType === 'HOME_PICKUP') {
                        setBookingAddress(p.address || '');
                        setBookingPincode(p.pincode || '517501');
                      }
                      setOrderAccessMode(p.patientAccessMode || 'FULL_PORTAL_ACCESS');
                    }
                  }}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '9px', border: '1px solid #CBD5E1', fontSize: '0.84rem', fontWeight: '700' }}
                >
                  <option value="">-- Choose a Patient ({patients.length}) --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.phone})</option>
                  ))}
                </select>
              </div>

              {/* Selected Items with Editable Patient Price */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '230px', overflowY: 'auto' }}>
                {cart.length === 0 ? (
                  <div style={{ padding: '1.1rem', textAlign: 'center', borderRadius: '10px', backgroundColor: '#F8FAFC', color: '#64748B', fontSize: '0.8rem' }}>
                    Add tests or packages from the left to build a patient quote.
                  </div>
                ) : (
                  cart.map(item => {
                    const overCap = terms.allowPriceMarkup && Number(item.patientPrice) > Number(item.maxAllowedPrice);
                    const belowBase = Number(item.patientPrice) < Number(item.basePrice);
                    return (
                      <div key={item.id} style={{ padding: '0.7rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: `1px solid ${overCap || belowBase ? '#EF4444' : '#E2E8F0'}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ fontWeight: '800', fontSize: '0.8rem' }}>{item.name}</div>
                          <button onClick={() => removeFromCart(item.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#EF4444' }}><Trash2 size={14} /></button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.4rem', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.72rem', color: '#64748B' }}>Base: ₹{item.basePrice} {terms.allowPriceMarkup ? `(Cap: ₹${item.maxAllowedPrice})` : ''}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: '700' }}>Patient ₹</span>
                            <input
                              type="number"
                              disabled={!terms.allowPriceMarkup}
                              min={item.basePrice}
                              max={item.maxAllowedPrice}
                              value={item.patientPrice}
                              onChange={e => updateCartItemPrice(item.id, e.target.value)}
                              style={{ width: '78px', padding: '0.32rem 0.45rem', borderRadius: '7px', border: '1px solid #CBD5E1', fontWeight: '800', fontSize: '0.82rem', backgroundColor: terms.allowPriceMarkup ? '#FFFFFF' : '#E2E8F0' }}
                            />
                          </div>
                        </div>
                        {(overCap || belowBase) && (
                          <div style={{ fontSize: '0.7rem', color: '#DC2626', fontWeight: '700', marginTop: '0.2rem' }}>
                            {overCap ? `Max allowed price is ₹${item.maxAllowedPrice}` : `Minimum price is ₹${item.basePrice}`}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pickup Type & Location Scheduling (Home / Hospital / Clinic) */}
              <div style={{ padding: '0.8rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#334155' }}>Sample Pickup Location & Schedule</label>
                  {(partner?.savedLocations || []).length > 0 && (
                    <select
                      defaultValue=""
                      onChange={e => e.target.value && applySavedLocation(e.target.value)}
                      style={{ padding: '0.28rem 0.5rem', borderRadius: '7px', border: '1px solid #CBD5E1', fontSize: '0.72rem', fontWeight: '700', backgroundColor: '#FFF' }}
                    >
                      <option value="">Use Saved Location...</option>
                      {(partner?.savedLocations || []).map(l => (
                        <option key={l.id} value={l.id}>{l.label} ({l.pincode})</option>
                      ))}
                    </select>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.35rem' }}>
                  {[
                    { id: 'HOME_PICKUP', label: 'Home Pickup', icon: Home },
                    { id: 'HOSPITAL_PICKUP', label: 'Hospital / Ward', icon: Building2 },
                    { id: 'CLINIC_PICKUP', label: 'My Clinic', icon: MapPin }
                  ].map(pt => {
                    const IconC = pt.icon;
                    const active = pickupType === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => {
                          setPickupType(pt.id);
                          if (pt.id === 'HOME_PICKUP' && selectedPatient) {
                            setBookingAddress(selectedPatient.address || '');
                            setBookingPincode(selectedPatient.pincode || '517501');
                          } else if (pt.id === 'CLINIC_PICKUP') {
                            const savedClinic = (partner?.savedLocations || []).find(l => l.pickupType === 'CLINIC_PICKUP');
                            if (savedClinic) applySavedLocation(savedClinic.id);
                            else if (partner?.address) setBookingAddress(partner.address);
                          }
                        }}
                        style={{
                          padding: '0.48rem 0.4rem', borderRadius: '8px', cursor: 'pointer',
                          border: `1.5px solid ${active ? '#006B70' : '#CBD5E1'}`,
                          backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                          color: active ? '#006B70' : '#475569',
                          fontWeight: '800', fontSize: '0.72rem',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem'
                        }}
                      >
                        <IconC size={13} /> {pt.label}
                      </button>
                    );
                  })}
                </div>

                {pickupType === 'HOSPITAL_PICKUP' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <input
                      placeholder="Hospital / Nursing Home Name *"
                      value={hospitalName}
                      onChange={e => setHospitalName(e.target.value)}
                      style={{ padding: '0.52rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.79rem', fontWeight: '700' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                      <input placeholder="Ward / Floor / Room / Bed No." value={wardBed} onChange={e => setWardBed(e.target.value)} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.78rem' }} />
                      <input placeholder="Nurse / Attendant Phone" value={attendantContact} onChange={e => setAttendantContact(e.target.value)} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.78rem' }} />
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                  <input placeholder="Date (e.g. Today)" value={bookingDate} onChange={e => setBookingDate(e.target.value)} style={{ padding: '0.52rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.79rem' }} />
                  <select value={bookingSlot} onChange={e => setBookingSlot(e.target.value)} style={{ padding: '0.52rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.79rem' }}>
                    <option>06:30 AM - 07:30 AM</option>
                    <option>07:30 AM - 08:30 AM</option>
                    <option>08:30 AM - 09:30 AM</option>
                    <option>10:00 AM - 11:30 AM</option>
                    <option>12:00 PM - 02:00 PM</option>
                    <option>04:00 PM - 06:00 PM</option>
                    <option>Urgent / Express Pickup</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.45rem' }}>
                  <input
                    placeholder={pickupType === 'HOSPITAL_PICKUP' ? 'Hospital Street / Area Address' : pickupType === 'CLINIC_PICKUP' ? 'Clinic / Practice Full Address' : 'Patient Home Address *'}
                    value={bookingAddress}
                    onChange={e => setBookingAddress(e.target.value)}
                    style={{ padding: '0.52rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.79rem' }}
                  />
                  <input placeholder="Pincode" value={bookingPincode} onChange={e => setBookingPincode(e.target.value)} style={{ padding: '0.52rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.79rem' }} />
                </div>

                <input placeholder="Landmark (e.g. Near RTC Bus Stand / Opp. Pharmacy)" value={bookingLandmark} onChange={e => setBookingLandmark(e.target.value)} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.78rem' }} />

                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    placeholder="Google Maps Pin / Location Link (optional)"
                    value={pickupMapLink}
                    onChange={e => setPickupMapLink(e.target.value)}
                    style={{ flex: 1, padding: '0.5rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.77rem' }}
                  />
                  <button
                    type="button"
                    onClick={handleDetectGpsLocation}
                    disabled={detectingGps}
                    title="Capture current GPS coordinates"
                    style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', border: 'none', backgroundColor: '#0284C7', color: '#FFF', fontWeight: '800', fontSize: '0.72rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', whiteSpace: 'nowrap' }}
                  >
                    <Crosshair size={13} /> {detectingGps ? '...' : 'GPS'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCurrentPickupLocation}
                    disabled={savingLocation}
                    title="Save this location for 1-click reuse"
                    style={{ padding: '0.5rem 0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', color: '#334155', fontWeight: '700', fontSize: '0.72rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', whiteSpace: 'nowrap' }}
                  >
                    <BookmarkPlus size={13} /> Save
                  </button>
                </div>
              </div>

              {/* 3-Level Patient Access & Report Visibility Control */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>Patient Access & Report Sharing Control</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {ACCESS_MODES.map(am => (
                    <label key={am.value} style={{
                      display: 'flex', alignItems: 'flex-start', gap: '0.48rem', padding: '0.48rem 0.65rem',
                      borderRadius: '9px', border: `1.5px solid ${orderAccessMode === am.value ? '#006B70' : '#E2E8F0'}`,
                      backgroundColor: orderAccessMode === am.value ? '#F0FDFA' : '#FFFFFF', cursor: 'pointer'
                    }}>
                      <input type="radio" checked={orderAccessMode === am.value} onChange={() => setOrderAccessMode(am.value)} style={{ marginTop: '0.15rem' }} />
                      <div>
                        <div style={{ fontWeight: '800', fontSize: '0.76rem', color: '#0F172A' }}>{am.short}</div>
                        <div style={{ fontSize: '0.69rem', color: '#64748B' }}>{am.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Payment Mode */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>Payment Mode</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {[
                    { id: 'DOORSTEP_QR', title: 'Patient Pays MedMarg at Doorstep (Cash / UPI)', desc: `MedMarg collects ₹${patientTotal} • ₹${estimatedPartnerEarning} credited to your wallet` },
                    { id: 'PARTNER_WALLET', title: `Pay via My Wallet Balance (Avail: ₹${(wallet.availableBalance || 0).toLocaleString()})`, desc: `Deducts only ₹${medmargNetCost} net cost • You collect ₹${patientTotal} from patient` },
                    { id: 'ONLINE_LINK', title: 'Patient Pays Online (Razorpay / UPI Link)', desc: `₹${estimatedPartnerEarning} credited to your wallet once paid & collected` }
                  ].map(pm => (
                    <label key={pm.id} style={{
                      display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '0.55rem 0.7rem',
                      borderRadius: '9px', border: `1.5px solid ${paymentMode === pm.id ? '#006B70' : '#E2E8F0'}`,
                      backgroundColor: paymentMode === pm.id ? '#F0FDFA' : '#FFFFFF', cursor: 'pointer'
                    }}>
                      <input type="radio" checked={paymentMode === pm.id} onChange={() => setPaymentMode(pm.id)} style={{ marginTop: '0.15rem' }} />
                      <div>
                        <div style={{ fontWeight: '800', fontSize: '0.78rem', color: '#0F172A' }}>{pm.title}</div>
                        <div style={{ fontSize: '0.71rem', color: '#64748B' }}>{pm.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              {cart.length > 0 && (
                <div style={{ padding: '0.85rem', borderRadius: '12px', backgroundColor: '#F0FDFA', border: '1px solid #99F6E4', fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Patient Total Quote:</span><strong>₹{patientTotal}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569', marginTop: '0.2rem' }}><span>MedMarg Base Total:</span><span>₹{baseTotal}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#047857', fontWeight: '800', marginTop: '0.25rem' }}><span>Your Estimated Profit:</span><span>₹{estimatedPartnerEarning}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0F172A', fontWeight: '900', marginTop: '0.25rem', paddingTop: '0.3rem', borderTop: '1px dashed #5EEAD4' }}>
                    <span>{paymentMode === 'PARTNER_WALLET' ? 'Deducted from Your Wallet:' : 'MedMarg Net Settlement:'}</span>
                    <span>₹{medmargNetCost}</span>
                  </div>
                </div>
              )}

              <button
                onClick={handleBookOrder}
                disabled={submittingOrder || cart.length === 0 || (partner && partner.status !== 'APPROVED')}
                style={{
                  padding: '0.82rem', borderRadius: '11px', border: 'none',
                  backgroundColor: cart.length === 0 ? '#CBD5E1' : '#006B70', color: '#FFFFFF',
                  fontWeight: '900', fontSize: '0.88rem', cursor: cart.length === 0 ? 'not-allowed' : 'pointer'
                }}
              >
                {submittingOrder ? 'Booking Order...' : (orderAccessMode === 'PARTNER_ONLY' ? 'Confirm Private Partner Booking' : 'Confirm Booking & Generate Tracking Link')}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: MY ONBOARDED PATIENTS */}
        {activeTab === 'PATIENTS' && (
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
            <div style={{ padding: '1.15rem 1.3rem', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900' }}>My Onboarded Patients ({patients.length})</h2>
                <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Patients onboarded here can track all orders via tracking link or by signing into MedMarg.</div>
              </div>
              <button onClick={() => setShowOnboardModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1rem', borderRadius: '10px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', fontSize: '0.82rem', cursor: 'pointer' }}>
                <UserPlus size={15} /> Onboard New Patient
              </button>
            </div>

            {patients.length === 0 ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>No onboarded patients yet. Click <strong>"Onboard New Patient"</strong> to add your first patient.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                      <th style={{ padding: '0.85rem 1rem' }}>Patient</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Contact</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Address</th>
                      <th style={{ padding: '0.85rem 1rem' }}>MedMarg Access Level</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Orders</th>
                      <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patients.map(p => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: '800' }}>{p.name}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{p.id} • {p.gender}, {p.age} yrs</div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: '700' }}>{p.phone}</div>
                          {p.email && <div style={{ fontSize: '0.73rem', color: '#64748B' }}>{p.email}</div>}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', color: '#475569' }}>{p.address || p.city} ({p.pincode})</td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <select
                            value={p.patientAccessMode || 'FULL_PORTAL_ACCESS'}
                            onChange={e => handleChangePatientAccess(p.id, e.target.value)}
                            style={{ padding: '0.35rem 0.5rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.74rem', fontWeight: '800', backgroundColor: '#F8FAFC' }}
                          >
                            {ACCESS_MODES.map(am => (
                              <option key={am.value} value={am.value}>{am.short}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: '800', color: '#006B70' }}>{p.ordersCount || 0} orders</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{p.lastOrderDate}</div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                          <button
                            onClick={() => {
                              setSelectedPatientId(p.id);
                              setBookingAddress(p.address || '');
                              setBookingPincode(p.pincode || '517501');
                              setOrderAccessMode(p.patientAccessMode || 'FULL_PORTAL_ACCESS');
                              setActiveTab('SEARCH_BOOK');
                            }}
                            style={{ padding: '0.45rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', fontSize: '0.76rem', cursor: 'pointer' }}
                          >
                            Book Tests
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REFERRED ORDERS & TRACKING */}
        {activeTab === 'ORDERS' && (
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
            <div style={{ padding: '1.15rem 1.3rem', borderBottom: '1px solid #E2E8F0' }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900' }}>Referred Orders & Patient Tracking ({orders.length})</h2>
              <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Share live tracking links directly with your patients (links show only your patient quote — never your internal share).</div>
            </div>

            {orders.length === 0 ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>No orders booked yet.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                      <th style={{ padding: '0.85rem 1rem' }}>Order, Patient & Pickup</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Tests / Packages</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Quote / Profit</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Status & Access</th>
                      <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Tracking & Report</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map(ord => {
                      const trackUrl = buildLocalTrackingUrl(ord);
                      const isPrivate = String(ord.patientAccessMode || '').toUpperCase() === 'PARTNER_ONLY';
                      const accStyle = accessBadgeStyle(ord.patientAccessMode || 'FULL_PORTAL_ACCESS');
                      const reportLink = getPartnerReportUrl(ord);
                      const pickupLabel = ord.pickupType === 'HOSPITAL_PICKUP'
                        ? `Hospital${ord.hospitalDetails?.hospitalName ? `: ${ord.hospitalDetails.hospitalName}` : ''}${ord.hospitalDetails?.wardBed ? ` (${ord.hospitalDetails.wardBed})` : ''}`
                        : ord.pickupType === 'CLINIC_PICKUP' ? 'Partner Clinic Pickup' : 'Home Pickup';
                      return (
                        <tr key={ord.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: '800' }}>{ord.id} • OTP: <span style={{ color: '#006B70' }}>{ord.handoverOtp || ord.otp || '----'}</span></div>
                            <div style={{ fontWeight: '700', color: '#0F172A' }}>{ord.patientName} ({ord.phone})</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{ord.date} ({ord.slot}) • <strong>{pickupLabel}</strong></div>
                            {ord.pickupLocation?.mapLink && (
                              <a href={ord.pickupLocation.mapLink} target="_blank" rel="noreferrer" style={{ fontSize: '0.71rem', color: '#0284C7', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', marginTop: '0.15rem' }}>
                                <MapPin size={11} /> Open Map Pin
                              </a>
                            )}
                          </td>
                          <td style={{ padding: '0.85rem 1rem', maxWidth: '220px' }}>{ord.items}</td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div>Patient: <strong>₹{ord.totalAmount}</strong></div>
                            <div style={{ color: '#047857', fontWeight: '800', fontSize: '0.76rem' }}>Profit: ₹{ord.partnerEarning || 0}</div>
                            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{ord.paymentMode}</div>
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: '800' }}>{ord.status}</div>
                            <div style={{ marginTop: '0.2rem' }}>
                              <span style={{
                                fontSize: '0.68rem', fontWeight: '800', padding: '0.14rem 0.42rem', borderRadius: '6px',
                                backgroundColor: ord.commissionStatus === 'CREDITED' || ord.commissionStatus === 'SETTLED_VIA_WALLET' ? '#ECFDF5' : '#FEF3C7',
                                color: ord.commissionStatus === 'CREDITED' || ord.commissionStatus === 'SETTLED_VIA_WALLET' ? '#047857' : '#B45309'
                              }}>
                                {ord.commissionStatus}
                              </span>
                            </div>
                            <div style={{ marginTop: '0.35rem' }}>
                              <select
                                value={ord.patientAccessMode || 'FULL_PORTAL_ACCESS'}
                                onChange={e => handleChangeOrderAccess(ord.id, e.target.value)}
                                style={{ padding: '0.22rem 0.4rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.69rem', fontWeight: '800', backgroundColor: accStyle.bg, color: accStyle.color }}
                              >
                                {ACCESS_MODES.map(am => (
                                  <option key={am.value} value={am.value}>{am.short}</option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {reportLink && (
                                <a href={reportLink} target="_blank" rel="noreferrer" style={{ padding: '0.4rem 0.65rem', borderRadius: '8px', backgroundColor: '#059669', color: '#FFF', fontWeight: '800', fontSize: '0.73rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <FileText size={12} /> Report PDF
                                </a>
                              )}
                              {isPrivate ? (
                                <span style={{ padding: '0.4rem 0.65rem', borderRadius: '8px', backgroundColor: '#FEF2F2', color: '#B91C1C', fontWeight: '800', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <Lock size={12} /> Private (Partner Only)
                                </span>
                              ) : (
                                <>
                                  <button onClick={() => copyText(trackUrl, 'Patient tracking link copied!')} style={{ padding: '0.4rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', fontSize: '0.73rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <Copy size={12} /> Copy
                                  </button>
                                  <button onClick={() => shareOrderOnWhatsApp(ord)} style={{ padding: '0.4rem 0.65rem', borderRadius: '8px', border: 'none', backgroundColor: '#16A34A', color: '#FFF', fontWeight: '800', fontSize: '0.73rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <Send size={12} /> WhatsApp
                                  </button>
                                  <a href={trackUrl} target="_blank" rel="noreferrer" style={{ padding: '0.4rem 0.65rem', borderRadius: '8px', backgroundColor: '#EFF6FF', color: '#1D4ED8', fontWeight: '800', fontSize: '0.73rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <ExternalLink size={12} /> Open
                                  </a>
                                </>
                              )}
                            </div>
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

        {/* TAB 4: EARNINGS, WALLET & PAYOUTS */}
        {activeTab === 'WALLET' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
              {[
                { label: 'Available to Spend / Withdraw', value: `₹${(wallet.availableBalance || 0).toLocaleString()}`, color: '#059669' },
                { label: 'Pending Collection Unlock', value: `₹${(wallet.pendingBalance || 0).toLocaleString()}`, color: '#D97706' },
                { label: 'Locked in Payout Request', value: `₹${(wallet.lockedForPayout || 0).toLocaleString()}`, color: '#7C3AED' },
                { label: 'Total Lifetime Earned', value: `₹${(wallet.totalEarned || 0).toLocaleString()}`, color: '#006B70' },
                { label: 'Spent on Referred Orders', value: `₹${(wallet.totalSpentOnOrders || 0).toLocaleString()}`, color: '#2563EB' },
                { label: 'Total Withdrawn', value: `₹${(wallet.totalWithdrawn || 0).toLocaleString()}`, color: '#0F172A' }
              ].map((c, idx) => (
                <div key={idx} style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', padding: '1rem 1.1rem', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748B', textTransform: 'uppercase' }}>{c.label}</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '900', color: c.color, marginTop: '0.25rem' }}>{c.value}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.1rem' }}>
              {/* Request Payout Form */}
              <form onSubmit={handleRequestPayout} style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900' }}>Request Bank / UPI Payout</h3>
                <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                  Available: <strong>₹{(wallet.availableBalance || 0).toLocaleString()}</strong> • Min Payout: <strong>₹{terms.minPayoutAmount || 500}</strong> (Or keep balance to pay for future referred patient orders!)
                </div>
                <input type="number" required min={terms.minPayoutAmount || 500} max={wallet.availableBalance || 0} placeholder={`Amount in ₹ (min ₹${terms.minPayoutAmount || 500})`} value={payoutForm.amount} onChange={e => setPayoutForm({ ...payoutForm, amount: e.target.value })} style={{ padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', fontWeight: '800' }} />
                <select value={payoutForm.method} onChange={e => setPayoutForm({ ...payoutForm, method: e.target.value })} style={{ padding: '0.62rem', borderRadius: '9px', border: '1px solid #CBD5E1', fontWeight: '700' }}>
                  <option value="UPI">Instant UPI Transfer</option>
                  <option value="BANK">Bank Transfer (IMPS / NEFT)</option>
                </select>
                {payoutForm.method === 'UPI' ? (
                  <input required placeholder="Your UPI ID (e.g. name@oksbi)" value={payoutForm.upiId} onChange={e => setPayoutForm({ ...payoutForm, upiId: e.target.value })} style={{ padding: '0.62rem', borderRadius: '9px', border: '1px solid #CBD5E1' }} />
                ) : (
                  <>
                    <input required placeholder="Account Holder Name" value={payoutForm.accountHolderName} onChange={e => setPayoutForm({ ...payoutForm, accountHolderName: e.target.value })} style={{ padding: '0.6rem', borderRadius: '9px', border: '1px solid #CBD5E1' }} />
                    <input required placeholder="Bank Name" value={payoutForm.bankName} onChange={e => setPayoutForm({ ...payoutForm, bankName: e.target.value })} style={{ padding: '0.6rem', borderRadius: '9px', border: '1px solid #CBD5E1' }} />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <input required placeholder="Account Number" value={payoutForm.accountNumber} onChange={e => setPayoutForm({ ...payoutForm, accountNumber: e.target.value })} style={{ padding: '0.6rem', borderRadius: '9px', border: '1px solid #CBD5E1' }} />
                      <input required placeholder="IFSC Code" value={payoutForm.ifscCode} onChange={e => setPayoutForm({ ...payoutForm, ifscCode: e.target.value })} style={{ padding: '0.6rem', borderRadius: '9px', border: '1px solid #CBD5E1' }} />
                    </div>
                  </>
                )}
                <div style={{ display: 'flex', gap: '0.55rem' }}>
                  <button type="button" disabled={savingPayoutDetails} onClick={handleSavePayoutDetails} style={{ flex: 1, padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', cursor: 'pointer' }}>
                    {savingPayoutDetails ? 'Saving...' : 'Save Bank/UPI'}
                  </button>
                  <button type="submit" disabled={requestingPayout || (wallet.availableBalance || 0) < (terms.minPayoutAmount || 500)} style={{ flex: 1.4, padding: '0.65rem', borderRadius: '9px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '900', cursor: 'pointer' }}>
                    {requestingPayout ? 'Submitting...' : 'Submit Payout Request'}
                  </button>
                </div>
              </form>

              {/* Payout History */}
              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.25rem' }}>
                <h3 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem', fontWeight: '900' }}>Payout Requests ({payouts.length})</h3>
                {payouts.length === 0 ? (
                  <div style={{ color: '#64748B', fontSize: '0.82rem' }}>No payout requests submitted yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '290px', overflowY: 'auto' }}>
                    {payouts.map(po => (
                      <div key={po.id} style={{ padding: '0.75rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: '800', fontSize: '0.85rem' }}>₹{po.amount} • {po.method}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{po.destination} • {new Date(po.requestedAt).toLocaleDateString()}</div>
                          {po.utrNumber && <div style={{ fontSize: '0.72rem', color: '#047857', fontWeight: '700' }}>UTR: {po.utrNumber}</div>}
                        </div>
                        <span style={{
                          padding: '0.2rem 0.55rem', borderRadius: '7px', fontWeight: '800', fontSize: '0.72rem',
                          backgroundColor: po.status === 'PAID' ? '#ECFDF5' : po.status === 'REJECTED' ? '#FEE2E2' : '#FEF3C7',
                          color: po.status === 'PAID' ? '#047857' : po.status === 'REJECTED' ? '#B91C1C' : '#B45309'
                        }}>
                          {po.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Passbook / Ledger */}
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
              <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #E2E8F0' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900' }}>Wallet Passbook & Transaction Ledger</h3>
              </div>
              {ledger.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.84rem' }}>No wallet transactions yet.</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                        <th style={{ padding: '0.75rem 1rem' }}>Date</th>
                        <th style={{ padding: '0.75rem 1rem' }}>Type</th>
                        <th style={{ padding: '0.75rem 1rem' }}>Details</th>
                        <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Amount</th>
                        <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Avail. Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.map(l => {
                        const isCredit = l.amount >= 0;
                        return (
                          <tr key={l.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                            <td style={{ padding: '0.75rem 1rem', color: '#64748B', whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString()}</td>
                            <td style={{ padding: '0.75rem 1rem', fontWeight: '800' }}>{l.type}</td>
                            <td style={{ padding: '0.75rem 1rem', color: '#334155' }}>{l.note}</td>
                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '900', color: isCredit ? '#059669' : '#DC2626' }}>
                              {isCredit ? '+' : ''}₹{l.amount}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '800' }}>₹{l.balanceAfter}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: MY TERMS & REFERRAL LINK */}
        {activeTab === 'OVERVIEW' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.2rem' }}>
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.4rem' }}>
              <h3 style={{ margin: '0 0 0.9rem', fontSize: '1.1rem', fontWeight: '900' }}>Your Agreed Commercial Terms</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.86rem' }}>
                <div><strong>Partner Name:</strong> {partner?.name}</div>
                <div><strong>Profession:</strong> {partner?.profession}</div>
                <div><strong>Status:</strong> <span style={{ color: '#059669', fontWeight: '800' }}>{partner?.status}</span></div>
                <div><strong>Base Revenue Share:</strong> {terms.commissionMode === 'FIXED_PER_ORDER' ? `₹${terms.commissionValue} per order` : `${terms.commissionValue}% of MedMarg Base Price`}</div>
                <div><strong>Price Markup Permission:</strong> {terms.allowPriceMarkup ? `Enabled (${terms.markupPartnerSharePercent}% of extra markup goes to you)` : 'Disabled (Fixed MedMarg Prices)'}</div>
                {terms.allowPriceMarkup && (
                  <div><strong>Maximum Selling Price Cap:</strong> {terms.markupCapMode === 'MRP' ? 'Up to printed MRP' : terms.markupCapMode === 'MAX_PERCENT' ? `Up to +${terms.markupCapValue}% above Base` : terms.markupCapMode === 'MAX_AMOUNT' ? `Up to +₹${terms.markupCapValue} above Base` : 'No Upper Cap'}</div>
                )}
                <div><strong>Minimum Payout Request:</strong> ₹{terms.minPayoutAmount || 500}</div>
              </div>
            </div>

            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.4rem' }}>
              <h3 style={{ margin: '0 0 0.7rem', fontSize: '1.1rem', fontWeight: '900' }}>Your Referral Code & Shareable Link</h3>
              <p style={{ fontSize: '0.82rem', color: '#64748B', marginTop: 0 }}>
                Share your referral code or link with patients so bookings are attributed to your partner account.
              </p>
              <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', backgroundColor: '#F0FDFA', border: '1px dashed #006B70', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', fontWeight: '800', color: '#0F766E' }}>REFERRAL CODE</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#004D40' }}>{partner?.referralCode || 'PENDING'}</div>
                </div>
                <button onClick={() => copyText(partner?.referralCode || '', 'Referral code copied!')} style={{ padding: '0.45rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>Copy Code</button>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input readOnly value={referralShareLink} style={{ flex: 1, padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem', backgroundColor: '#F8FAFC' }} />
                <button onClick={() => copyText(referralShareLink, 'Referral link copied!')} style={{ padding: '0.6rem 0.9rem', borderRadius: '8px', border: 'none', backgroundColor: '#0F172A', color: '#FFF', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer' }}>Copy Link</button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ONBOARD NEW PATIENT MODAL */}
      {showOnboardModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900' }}>Onboard New Patient</h3>
              <button onClick={() => setShowOnboardModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleOnboardPatient} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <input required placeholder="Patient Full Name *" value={onboardForm.name} onChange={e => setOnboardForm({ ...onboardForm, name: e.target.value })} style={{ padding: '0.62rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <input required placeholder="10-digit Mobile Number *" value={onboardForm.phone} onChange={e => setOnboardForm({ ...onboardForm, phone: e.target.value })} style={{ padding: '0.62rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                <input type="email" placeholder="Email (optional)" value={onboardForm.email} onChange={e => setOnboardForm({ ...onboardForm, email: e.target.value })} style={{ padding: '0.62rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem' }}>
                <input type="number" placeholder="Age" value={onboardForm.age} onChange={e => setOnboardForm({ ...onboardForm, age: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                <select value={onboardForm.gender} onChange={e => setOnboardForm({ ...onboardForm, gender: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
                <input placeholder="Pincode" value={onboardForm.pincode} onChange={e => setOnboardForm({ ...onboardForm, pincode: e.target.value })} style={{ padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              </div>
              <input placeholder="Home Collection Address" value={onboardForm.address} onChange={e => setOnboardForm({ ...onboardForm, address: e.target.value })} style={{ padding: '0.62rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: '800', color: '#334155', marginBottom: '0.3rem' }}>Default MedMarg Access for This Patient</label>
                <select value={onboardForm.patientAccessMode} onChange={e => setOnboardForm({ ...onboardForm, patientAccessMode: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontWeight: '700', fontSize: '0.82rem' }}>
                  {ACCESS_MODES.map(am => (
                    <option key={am.value} value={am.value}>{am.short}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.3rem' }}>
                <button type="button" onClick={() => setShowOnboardModal(false)} style={{ padding: '0.6rem 1rem', borderRadius: '9px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={onboarding} style={{ padding: '0.6rem 1.2rem', borderRadius: '9px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>
                  {onboarding ? 'Saving...' : 'Onboard Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BOOKING CONFIRMED + SHARE TRACKING LINK MODAL */}
      {bookedOrderModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#059669', marginBottom: '0.6rem' }}>
              <CheckCircle2 size={24} />
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '900' }}>Order Confirmed — {bookedOrderModal.id}</h3>
            </div>
            <p style={{ fontSize: '0.84rem', color: '#475569', marginTop: 0 }}>
              {bookedOrderModal.patientAccessMode === 'PARTNER_ONLY'
                ? `Private partner-managed booking confirmed for ${bookedOrderModal.patientName}. No MedMarg login, tracking link, or SMS/email was shared with the patient. Reports will be delivered directly to your console.`
                : `Booked for ${bookedOrderModal.patientName} (${bookedOrderModal.phone}). Share the live tracking link below so they can track their phlebotomist, view handover OTP, and download reports.`}
            </p>
            <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '0.8rem', marginBottom: '1rem' }}>
              <div><strong>Patient Price:</strong> ₹{bookedOrderModal.totalAmount}</div>
              <div><strong>Your Profit:</strong> <span style={{ color: '#047857', fontWeight: '800' }}>₹{bookedOrderModal.partnerEarning}</span> ({bookedOrderModal.commissionStatus})</div>
              <div><strong>Handover OTP:</strong> <span style={{ color: '#006B70', fontWeight: '900' }}>{bookedOrderModal.handoverOtp || bookedOrderModal.otp}</span></div>
              <div><strong>Pickup:</strong> {bookedOrderModal.pickupType?.replace(/_/g, ' ')} — {bookedOrderModal.address}</div>
              {bookedOrderModal.patientAccessMode !== 'PARTNER_ONLY' && (
                <div style={{ marginTop: '0.45rem', wordBreak: 'break-all', color: '#006B70', fontWeight: '700' }}>
                  {buildLocalTrackingUrl(bookedOrderModal)}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              {bookedOrderModal.patientAccessMode !== 'PARTNER_ONLY' && (
                <>
                  <button onClick={() => shareOrderOnWhatsApp(bookedOrderModal)} style={{ flex: 1, padding: '0.68rem', borderRadius: '10px', border: 'none', backgroundColor: '#16A34A', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>Share on WhatsApp</button>
                  <button onClick={() => copyText(buildLocalTrackingUrl(bookedOrderModal), 'Tracking link copied!')} style={{ flex: 1, padding: '0.68rem', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '800', cursor: 'pointer' }}>Copy Tracking Link</button>
                </>
              )}
              <button onClick={() => setBookedOrderModal(null)} style={{ width: '100%', padding: '0.6rem', borderRadius: '10px', border: 'none', backgroundColor: '#0F172A', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
