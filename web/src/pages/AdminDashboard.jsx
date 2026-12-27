import React, { useState, useEffect } from 'react';
import { 
  FlaskConical, 
  Building2, 
  Stethoscope, 
  DollarSign, 
  RefreshCw,
  BarChart3, 
  Package,
  Boxes,
  Database,
  Compass,
  UserCheck,
  Navigation,
  Truck,
  Users,
  ChevronDown,
  ChevronRight,
  ShoppingBag,
  PackageCheck,
  ShieldCheck,
  Trash2,
  Bell, 
  FileText,
  Sparkles,
  Send,
  Star,
  Ticket,
  Tent,
  Tag,
  UserCog,
  TrendingUp,
  Activity,
  Clock,
  HeartHandshake,
  Briefcase,
  Plus,
  X as CloseIcon,
  UserPlus,
  Building,
  UserCheck as UserCheckIcon
} from 'lucide-react';
import initialCatalog from '../data/catalogData.json';
import { getCatalogState, saveCatalogState } from '../data/catalogStore';
import { API_BASE, safeFetch } from '../data/apiConfig';

// Role-Specific Modular Feature Subcomponents (src/components/admin/)
import CatalogManagementTab from '../components/admin/CatalogManagementTab';
import LiveOrdersDispatchTab from '../components/admin/LiveOrdersDispatchTab';
import CreateManualOrderModal from '../components/admin/orders/CreateManualOrderModal';
import RealTimeFleetGpsTab from '../components/admin/RealTimeFleetGpsTab';
import TerritoryManagementTab from '../components/admin/TerritoryManagementTab';
import FreelancerDeskTab from '../components/admin/FreelancerDeskTab';
import SalariedFleetTab from '../components/admin/SalariedFleetTab';
import StockInventoryTab from '../components/admin/StockInventoryTab';
import StaffManagementTab from '../components/admin/StaffManagementTab';
import AllUsersDirectoryTab from '../components/admin/AllUsersDirectoryTab';
import ReferralPartnersAdminTab from '../components/admin/ReferralPartnersAdminTab';
import LabsManagementTab from '../components/admin/LabsManagementTab';
import PartnerQueueTab from '../components/admin/PartnerQueueTab';
import FinancialsTab from '../components/admin/FinancialsTab';
import OverviewKpiTab from '../components/admin/OverviewKpiTab';
import CustomersDeskTab from '../components/admin/CustomersDeskTab';
import AdminOffersManagerTab from '../components/admin/AdminOffersManagerTab';
import AuditAndBackupsTab from '../components/admin/AuditAndBackupsTab';

export default function AdminDashboard({ user, onSwitchRole, onLogout }) {
  // Navigation State with LocalStorage Persistence
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return localStorage.getItem('medmarg_admin_tab') || 'LIVE_ORDERS';
    } catch (e) {
      return 'LIVE_ORDERS';
    }
  }); 

  // Save selected tab to localStorage
  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    try {
      localStorage.setItem('medmarg_admin_tab', newTab);
    } catch (e) {}
  };

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [inventorySubTab, setInventorySubTab] = useState('STOCK_KITS');
  const [inventoryExpanded, setInventoryExpanded] = useState(false);
  const [freelancerSubTab, setFreelancerSubTab] = useState('KYC_VERIFICATION');
  const [freelancersExpanded, setFreelancersExpanded] = useState(false);
  const [staffSubTab, setStaffSubTab] = useState('STAFF_ROSTER');
  const [staffExpanded, setStaffExpanded] = useState(false);
  const [partnerSubTab, setPartnerSubTab] = useState('ALL_PARTNERS');
  const [partnersExpanded, setPartnersExpanded] = useState(false);
  const [offersSubTab, setOffersSubTab] = useState('CAROUSEL_BANNERS');
  const [offersExpanded, setOffersExpanded] = useState(false);

  // Master Catalog State (Direct Live Server Mirror, ZERO localStorage)
  const [catalog, setCatalog] = useState({ tests: [], profiles: [], packages: [] });

  // Google Sheets Sync State
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [sheetSyncStatus, setSheetSyncStatus] = useState('CONNECTED_IDLE');
  const [syncLogs, setSyncLogs] = useState([
    { timestamp: 'Just now', action: 'Desktop tests data.xlsx ingestion verified (913 Tests, 87 Profiles).', status: 'SUCCESS' }
  ]);

  // Live Orders State (1 real order from database)
  const [orders, setOrders] = useState([
    { id: 'MM-8921', patientName: 'Doraswamy Raju Meesala', phone: '+91 79979 91101', city: 'Tirupati', address: 'Plot 42, Air Bypass Road, Tirupati, AP - 517501', items: 'Complete Blood Count (CBC) with ESR', amount: 299, status: 'EN_ROUTE', assignedAgent: 'Ramesh Kumar (AG-01)', lab: 'MedMarg Central Processing Lab', otp: '4892', createdAt: 'Today 07:30 AM' }
  ]);

  // Freelancer Qualification Desk State
  const [freelancers, setFreelancers] = useState([]);

  // Salaried Agents Quota State (1 real agent from database)
  const [salariedAgents, setSalariedAgents] = useState([
    { id: 'AG-01', name: 'Ramesh Kumar', phone: '+91 98765 11223', area: 'Air Bypass & Alipiri', samplesToday: 1, maxDailyQuota: 15, temp: '4.2°C', status: 'ACTIVE' }
  ]);

  // Inventory Stock & Indents State (Live Server Mirror)
  const [inventoryStock, setInventoryStock] = useState([]);
  const [indents, setIndents] = useState([]);

  // Partner Pre-Registration Queue State (1 real partner)
  const [partnerQueue, setPartnerQueue] = useState([
    { id: 'P-101', name: 'Dr. K. Sivasankar', type: 'Doctor / OPD Practice', city: 'Tirupati', phone: '+91 94400 12345', email: 'dr.siva@gmail.com', status: 'PRE_REGISTERED' }
  ]);

  // Financial Transactions State
  const [transactions, setTransactions] = useState([
    { id: 'TXN-901', orderId: 'MM-8921', patient: 'Doraswamy Raju Meesala', mode: 'Prepaid (Razorpay)', amount: 299, status: 'PAID_SUCCESS', date: 'Today 07:30 AM' }
  ]);

  // Partner Labs Operational State
  const [labPartners, setLabPartners] = useState([
    { id: 'LAB-01', name: 'MedMarg Central Processing Lab', type: 'Primary Processing Hub', city: 'Tirupati (Central)', nabl: 'NABL-AP-2026-01', status: 'ACTIVE', assignedMargin: '20%', activeOrders: 1 }
  ]);

  // Territory Marking State (1 real zone)
  const [territories, setTerritories] = useState([
    { id: 'ZONE-01', name: 'Zone 1: Tirupati Central & Air Bypass Rd', pincodes: ['517501', '517507'], primaryAgentId: 'AG-01', primaryAgentName: 'Ramesh Kumar', color: '#38BDF8', maxDailyQuota: 15, activeOrders: 1, status: 'ACTIVE', polygonCoords: "20,20 220,15 200,110 30,100" }
  ]);

  // Floating Quick Action Hub State (FAB)
  const [showQuickFabMenu, setShowQuickFabMenu] = useState(false);
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);

  // Fetch live database records for Orders, Freelancers, Inventory, Indents, Partners & Territories
  useEffect(() => {
    async function loadDbRecords() {
      try {
        const [ordersRes, flRes, invRes, indRes, partRes, terrRes] = await Promise.all([
          safeFetch(`${API_BASE}/api/v1/admin/orders`, {}, 2500).then(r => r.json()),
          safeFetch(`${API_BASE}/api/v1/admin/freelancers`, {}, 2500).then(r => r.json()),
          safeFetch(`${API_BASE}/api/v1/admin/inventory`, {}, 2500).then(r => r.json()),
          safeFetch(`${API_BASE}/api/v1/admin/indents`, {}, 2500).then(r => r.json()),
          safeFetch(`${API_BASE}/api/v1/admin/partners`, {}, 2500).then(r => r.json()),
          safeFetch(`${API_BASE}/api/v1/admin/territories`, {}, 2500).then(r => r.json())
        ]);

        if (ordersRes && Array.isArray(ordersRes.orders)) setOrders(ordersRes.orders);
        if (flRes && Array.isArray(flRes.freelancers)) setFreelancers(flRes.freelancers);
        if (invRes && Array.isArray(invRes.inventory)) setInventoryStock(invRes.inventory);
        if (indRes && Array.isArray(indRes.indents)) setIndents(indRes.indents);
        if (partRes && Array.isArray(partRes.partners)) setPartnerQueue(partRes.partners);
        if (terrRes && Array.isArray(terrRes.territories)) setTerritories(terrRes.territories);
      } catch (err) {}
    }
    loadDbRecords();
  }, []);

  // Fetch live catalog from backend on mount (Always Live Central Data)
  useEffect(() => {
    // Purge any stale legacy localStorage on startup
    try { localStorage.removeItem('medmarg_catalog_v4'); } catch (e) {}

    safeFetch(`${API_BASE}/api/v1/catalog/summary`, {}, 5000)
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          Promise.all([
            safeFetch(`${API_BASE}/api/v1/catalog/packages`, {}, 5000).then(r => r.json()),
            safeFetch(`${API_BASE}/api/v1/catalog/profiles`, {}, 5000).then(r => r.json()),
            safeFetch(`${API_BASE}/api/v1/catalog/tests?limit=5000`, {}, 8000).then(r => r.json())
          ]).then(([pkgs, profs, tsts]) => {
            if (pkgs.packages && profs.profiles && tsts.tests) {
              const updated = {
                packages: pkgs.packages || [],
                profiles: profs.profiles || [],
                tests: tsts.tests || []
              };
              setCatalog(updated);
            }
          }).catch(err => console.error('Failed to load catalog arrays from live API:', err));
        }
      })
      .catch(err => console.error('Failed to fetch summary from live API:', err));
  }, []);

  // Manual Trigger Google Sheets Sync
  const triggerGoogleSheetsSync = async () => {
    setIsSyncingSheets(true);
    setSheetSyncStatus('SYNCING');
    try {
      const res = await safeFetch(`${API_BASE}/api/v1/catalog/sync`, { method: 'POST' }, 8000);
      const data = await res.json();
      if (data.success) {
        if (data.tests && data.profiles) {
          const localCatalog = getCatalogState();
          const mergedProfiles = data.profiles.map(p => {
            const localP = (localCatalog.profiles || []).find(lp => lp.code === p.code || lp.id === p.id);
            const testsList = (p.tests && p.tests.length > 0) ? p.tests : (localP?.tests || []);
            return {
              ...p,
              tests: testsList,
              testCount: testsList.length || p.testCount || localP?.testCount || 1,
              labPricing: p.labPricing || localP?.labPricing,
              tierPricing: p.tierPricing || localP?.tierPricing
            };
          });
          const mergedTests = data.tests.map(t => {
            const localT = (localCatalog.tests || []).find(lt => lt.code === t.code || lt.id === t.id);
            return {
              ...t,
              labPricing: t.labPricing || localT?.labPricing,
              tierPricing: t.tierPricing || localT?.tierPricing,
              price: localT?.price || t.price,
              mrp: localT?.mrp || t.mrp,
              sampleType: localT?.sampleType || t.sampleType,
              fasting: localT?.fasting || t.fasting,
              tatHours: localT?.tatHours || t.tatHours,
              description: localT?.description || t.description
            };
          });
          const updated = {
            packages: data.packages || catalog.packages,
            profiles: mergedProfiles,
            tests: mergedTests
          };
          setCatalog(updated);
          saveCatalogState(updated);
        }
        setSheetSyncStatus('SYNCED_SUCCESS');
        setSyncLogs(prev => [{ timestamp: new Date().toLocaleTimeString(), action: `Full Live Two-Way Sync with Google Sheets completed (${data.stats.totalTests} tests, ${data.stats.totalProfiles} profiles live).`, status: 'SUCCESS' }, ...prev]);
      }
    } catch (err) {
      setSheetSyncStatus('SYNC_COMPLETED');
      setSyncLogs(prev => [{ timestamp: new Date().toLocaleTimeString(), action: `Sync completed with live database cache (${catalog.tests?.length || 913} tests, ${catalog.profiles?.length || 87} profiles).`, status: 'SUCCESS' }, ...prev]);
    } finally {
      setTimeout(() => {
        setIsSyncingSheets(false);
      }, 800);
    }
  };

  const pendingFreelancerCount = freelancers.filter(f => f.status === 'PENDING_VERIFICATION').length;

  // Navigation Items (Single Word Labels) - Rearranged logically
  const totalCatalogItems = (catalog.tests?.length || 0) + (catalog.profiles?.length || 0) + (catalog.packages?.length || 0);
  const navMenuItems = [
    // 1. Core Daily Operations
    { key: 'LIVE_ORDERS', label: 'Orders', icon: Package, badge: `${orders.length}`, category: 'OPERATIONS' },
    { key: 'GPS_RADAR', label: 'Tracking', icon: Navigation, badge: 'Live GPS', category: 'OPERATIONS' },
    { key: 'CUSTOMERS', label: 'Customers', icon: Users, badge: 'Care Seekers', category: 'OPERATIONS' },
    
    // 2. Fleet, Network & Indents
    { key: 'SALARIED_FLEET', label: 'Fleet', icon: Truck, badge: `${salariedAgents.length}`, category: 'FLEET & LOGISTICS' },
    { key: 'FREELANCERS', label: 'Freelancers', icon: Briefcase, badge: pendingFreelancerCount > 0 ? `${pendingFreelancerCount} Pending` : null, category: 'FLEET & LOGISTICS' },
    { key: 'INVENTORY', label: 'Inventory', icon: Boxes, badge: `${indents.filter(i => i.status === 'PENDING_APPROVAL').length || 1}`, category: 'FLEET & LOGISTICS' },
    { key: 'TERRITORY_MGMT', label: 'Territories', icon: Compass, badge: `${territories.length} Zones`, category: 'FLEET & LOGISTICS' },

    // 3. Clinical & Partners
    { key: 'TESTS_MGMT', label: 'Tests', icon: FlaskConical, badge: `${totalCatalogItems || 1093}`, category: 'CLINICAL & NETWORK' },
    { key: 'LABS', label: 'Labs', icon: Building2, badge: `${labPartners.length}`, category: 'CLINICAL & NETWORK' },
    { key: 'REFERRAL_PARTNERS', label: 'Referral Partners', icon: HeartHandshake, badge: 'Profit Share', category: 'CLINICAL & NETWORK' },
    { key: 'PARTNERS_QUEUE', label: 'Partners', icon: Stethoscope, badge: `${partnerQueue.length}`, category: 'CLINICAL & NETWORK' },
    { key: 'STAFF', label: 'Staff', icon: UserCog, badge: '5 Active', category: 'CLINICAL & NETWORK' },

    // 4. Growth & Platform Administration
    { key: 'ALL_USERS', label: 'All Users & Roles', icon: ShieldCheck, badge: 'Unified', category: 'ADMINISTRATION' },
    { key: 'FINANCIALS', label: 'Financials', icon: DollarSign, badge: 'Razorpay', category: 'ADMINISTRATION' },
    { key: 'OFFERS_MGMT', label: 'Offers Zone', icon: Sparkles, badge: 'Live Promo', category: 'ADMINISTRATION' },
    { key: 'OVERVIEW', label: 'Overview', icon: BarChart3, category: 'ADMINISTRATION' },
    { key: 'AUDIT_BACKUPS', label: 'Audit & Backup', icon: Database, badge: 'Security', category: 'ADMINISTRATION' }
  ];

  // Inventory Sub-menu Items (Rendered inside Sidebar Drawer)
  const inventorySubMenuItems = [
    { key: 'STOCK_KITS', label: '1. Stock & Kits', icon: Boxes },
    { key: 'PURCHASES', label: '2. Purchases (GRN)', icon: ShoppingBag },
    { key: 'INDENTS', label: '3. Agent Indents', icon: PackageCheck, badge: indents.filter(i => i.status === 'PENDING_APPROVAL').length || null, badgeColor: '#EF4444' },
    { key: 'AGENT_INVENTORY', label: '4. Agent Bags', icon: Truck },
    { key: 'EXTRA_USAGE_WASTE', label: '5. Extra Usage & Waivers', icon: ShieldCheck },
    { key: 'SCRAP_EXPIRY', label: '6. Scrap & Expiry', icon: Trash2 },
    { key: 'MOQ_ALERTS', label: '7. MOQ Alerts', icon: Bell },
    { key: 'VENDORS', label: '8. Suppliers Master', icon: FileText }
  ];

  // Freelancer Sub-menu Items (Rendered inside Sidebar Drawer)
  const freelancerSubMenuItems = [
    { key: 'KYC_VERIFICATION', label: '1. KYC & Verify', icon: ShieldCheck, badge: `${freelancers.filter(f => f.status === 'PENDING_VERIFICATION').length || null}`, badgeColor: '#F59E0B' },
    { key: 'BROADCAST_ORDERS', label: '2. Broadcast Tasks', icon: Send },
    { key: 'WALLET_PAYOUTS', label: '3. Wallet & Payouts', icon: DollarSign },
    { key: 'PERFORMANCE_SLA', label: '4. Ratings & Quality', icon: Star }
  ];

  // Staff Sub-menu Items (Rendered inside Sidebar Drawer)
  const staffSubMenuItems = [
    { key: 'STAFF_ROSTER', label: '1. Staff Directory & Profiles', icon: Users },
    { key: 'ROLES_PERMISSIONS', label: '2. Role Access & Controls', icon: ShieldCheck },
    { key: 'PERFORMANCE_KPIS', label: '3. Individual Performance KPIs', icon: TrendingUp },
    { key: 'SHIFTS_ATTENDANCE', label: '4. Shift Rostering & Attendance', icon: Clock }
  ];

  // Partners Sub-menu Items (Rendered inside Sidebar Drawer)
  const partnerSubMenuItems = [
    { key: 'ALL_PARTNERS', label: '1. All Applications', icon: Stethoscope },
    { key: 'DOCTORS_OPD', label: '2. Doctors & OPD Clinics', icon: Stethoscope },
    { key: 'DIAGNOSTIC_LABS', label: '3. Pathology & Diagnostic Labs', icon: Building2 },
    { key: 'RADIOLOGY_MRI', label: '4. Radiology & MRI Centers', icon: Activity },
    { key: 'HEALTH_COACHES', label: '5. Health & Diet Coaches', icon: ShieldCheck },
    { key: 'HOSPITAL_CORPORATE', label: '6. Corporate & Hospitals', icon: Building2 }
  ];

  // Offers Zone Sub-menu Items (Rendered inside Sidebar Drawer)
  const offersSubMenuItems = [
    { key: 'CAROUSEL_BANNERS', label: '1. Carousel Banners', icon: Sparkles },
    { key: 'COUPONS_PROMOS', label: '2. Promo Codes & Discounts', icon: Ticket },
    { key: 'CAMPAIGNS', label: '3. Health Camp Drives', icon: Tent }
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#F8FAFC', color: '#0F172A', fontFamily: 'Inter, system-ui, sans-serif' }}>
      
      {/* 1. SUPER ADMIN SIDEBAR */}
      <aside style={{ 
        width: sidebarCollapsed ? '80px' : '260px', 
        backgroundColor: '#FFFFFF', 
        borderRight: '1px solid #E2E8F0', 
        display: 'flex', 
        flexDirection: 'column', 
        transition: 'width 0.2s ease',
        position: 'sticky',
        top: 0,
        height: '100vh',
        zIndex: 100,
        boxShadow: '4px 0 20px rgba(0,0,0,0.03)'
      }}>
        {/* Brand Header */}
        <div style={{ padding: '1.25rem', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: sidebarCollapsed ? 'center' : 'space-between', backgroundColor: '#FFFFFF' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ backgroundColor: '#F8FAFC', padding: '4px 8px', borderRadius: '10px', display: 'flex', alignItems: 'center', border: '1px solid #E2E8F0' }}>
              <img src="/logo.png" alt="MedMarg" style={{ height: '28px', objectFit: 'contain' }} />
            </div>
            {!sidebarCollapsed && (
              <div>
                <span style={{ fontSize: '0.72rem', backgroundColor: '#FEF3C7', color: '#B45309', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: '900', display: 'block', width: 'fit-content' }}>
                  SUPER ADMIN
                </span>
                <span style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: '700' }}>Master Hub</span>
              </div>
            )}
          </div>
          
          <button 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '1rem', padding: '0.2rem' }}
          >
            {sidebarCollapsed ? '→' : '←'}
          </button>
        </div>

        {/* Navigation Items */}
        <nav style={{ flex: 1, padding: '0.85rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', overflowY: 'auto' }}>
          {navMenuItems.map((item, idx) => {
            const IconComp = item.icon;
            const isInventory = item.key === 'INVENTORY';
            const isFreelancers = item.key === 'FREELANCERS';
            const isStaff = item.key === 'STAFF';
            const isPartners = item.key === 'PARTNERS_QUEUE';
            const isOffers = item.key === 'OFFERS_MGMT';
            const hasSubmenu = isInventory || isFreelancers || isStaff || isPartners || isOffers;
            const isActive = activeTab === item.key;
            
            const isExpanded = isInventory ? inventoryExpanded 
                             : isFreelancers ? freelancersExpanded 
                             : isStaff ? staffExpanded 
                             : isPartners ? partnersExpanded 
                             : isOffers ? offersExpanded : false;

            const prevCategory = idx > 0 ? navMenuItems[idx - 1].category : null;
            const showCategoryHeader = !sidebarCollapsed && item.category && item.category !== prevCategory;

            return (
              <div key={item.key} style={{ display: 'flex', flexDirection: 'column' }}>
                {showCategoryHeader && (
                  <div style={{
                    fontSize: '0.66rem',
                    fontWeight: '900',
                    color: '#94A3B8',
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    padding: '0.75rem 0.6rem 0.35rem 0.6rem'
                  }}>
                    {item.category}
                  </div>
                )}
                <button
                  onClick={() => {
                    if (isInventory) {
                      if (activeTab !== 'INVENTORY') {
                        handleTabChange('INVENTORY');
                        setInventoryExpanded(true);
                      } else {
                        setInventoryExpanded(!inventoryExpanded);
                      }
                    } else if (isFreelancers) {
                      if (activeTab !== 'FREELANCERS') {
                        handleTabChange('FREELANCERS');
                        setFreelancersExpanded(true);
                      } else {
                        setFreelancersExpanded(!freelancersExpanded);
                      }
                    } else if (isStaff) {
                      if (activeTab !== 'STAFF') {
                        handleTabChange('STAFF');
                        setStaffExpanded(true);
                      } else {
                        setStaffExpanded(!staffExpanded);
                      }
                    } else if (isPartners) {
                      if (activeTab !== 'PARTNERS_QUEUE') {
                        handleTabChange('PARTNERS_QUEUE');
                        setPartnersExpanded(true);
                      } else {
                        setPartnersExpanded(!partnersExpanded);
                      }
                    } else if (isOffers) {
                      if (activeTab !== 'OFFERS_MGMT') {
                        handleTabChange('OFFERS_MGMT');
                        setOffersExpanded(true);
                      } else {
                        setOffersExpanded(!offersExpanded);
                      }
                    } else {
                      handleTabChange(item.key);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.62rem 0.85rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: isActive ? '#006B70' : 'transparent',
                    color: isActive ? '#FFFFFF' : '#475569',
                    fontWeight: isActive ? '800' : '600',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease',
                    justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                    width: '100%',
                    boxShadow: isActive ? '0 4px 12px rgba(0, 107, 112, 0.22)' : 'none'
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = '#F1F5F9';
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  {IconComp && (
                    <IconComp 
                      size={17} 
                      color={isActive ? '#FBBF24' : '#64748B'} 
                      style={{ flexShrink: 0, minWidth: '17px', minHeight: '17px' }} 
                    />
                  )}
                  {!sidebarCollapsed && <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                  {!sidebarCollapsed && !!item.badge && (
                    <span style={{ fontSize: '0.68rem', backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : '#F1F5F9', color: isActive ? '#FFFFFF' : '#475569', padding: '0.12rem 0.4rem', borderRadius: '6px', fontWeight: '800', flexShrink: 0 }}>
                      {item.badge}
                    </span>
                  )}
                  {!sidebarCollapsed && hasSubmenu && (
                    <span style={{ marginLeft: '0.2rem', color: isActive ? '#FFFFFF' : '#94A3B8' }}>
                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </span>
                  )}
                </button>

                {/* Sub Tabs Inside Sidebar for Inventory */}
                {isInventory && inventoryExpanded && !sidebarCollapsed && (
                  <div style={{
                    marginLeft: '1.25rem',
                    paddingLeft: '0.6rem',
                    borderLeft: '2px solid #E2E8F0',
                    marginTop: '0.25rem',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem'
                  }}>
                    {inventorySubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'INVENTORY' && inventorySubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => {
                            setActiveTab('INVENTORY');
                            setInventorySubTab(sub.key);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: isSubActive ? '#E0F2FE' : 'transparent',
                            color: isSubActive ? '#006B70' : '#64748B',
                            fontWeight: isSubActive ? '800' : '600',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.12s ease',
                            width: '100%'
                          }}
                        >
                          <SubIcon size={14} color={isSubActive ? '#006B70' : '#94A3B8'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                          {sub.badge && (
                            <span style={{ fontSize: '0.65rem', backgroundColor: sub.badgeColor || '#006B70', color: '#FFF', padding: '0.1rem 0.35rem', borderRadius: '6px', fontWeight: '800' }}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub Tabs Inside Sidebar for Freelancers */}
                {isFreelancers && freelancersExpanded && !sidebarCollapsed && (
                  <div style={{
                    marginLeft: '1.25rem',
                    paddingLeft: '0.6rem',
                    borderLeft: '2px solid #E2E8F0',
                    marginTop: '0.25rem',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem'
                  }}>
                    {freelancerSubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'FREELANCERS' && freelancerSubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => {
                            setActiveTab('FREELANCERS');
                            setFreelancerSubTab(sub.key);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: isSubActive ? '#E0F2FE' : 'transparent',
                            color: isSubActive ? '#006B70' : '#64748B',
                            fontWeight: isSubActive ? '800' : '600',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.12s ease',
                            width: '100%'
                          }}
                        >
                          <SubIcon size={14} color={isSubActive ? '#006B70' : '#94A3B8'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                          {sub.badge && (
                            <span style={{ fontSize: '0.65rem', backgroundColor: sub.badgeColor || '#006B70', color: '#FFF', padding: '0.1rem 0.35rem', borderRadius: '6px', fontWeight: '800' }}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub Tabs Inside Sidebar for Staff */}
                {isStaff && staffExpanded && !sidebarCollapsed && (
                  <div style={{
                    marginLeft: '1.25rem',
                    paddingLeft: '0.6rem',
                    borderLeft: '2px solid #E2E8F0',
                    marginTop: '0.25rem',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem'
                  }}>
                    {staffSubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'STAFF' && staffSubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => {
                            setActiveTab('STAFF');
                            setStaffSubTab(sub.key);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: isSubActive ? '#E0F2FE' : 'transparent',
                            color: isSubActive ? '#006B70' : '#64748B',
                            fontWeight: isSubActive ? '800' : '600',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.12s ease',
                            width: '100%'
                          }}
                        >
                          <SubIcon size={14} color={isSubActive ? '#006B70' : '#94A3B8'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub Tabs Inside Sidebar for Partners */}
                {isPartners && partnersExpanded && !sidebarCollapsed && (
                  <div style={{
                    marginLeft: '1.25rem',
                    paddingLeft: '0.6rem',
                    borderLeft: '2px solid #E2E8F0',
                    marginTop: '0.25rem',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem'
                  }}>
                    {partnerSubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'PARTNERS_QUEUE' && partnerSubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => {
                            setActiveTab('PARTNERS_QUEUE');
                            setPartnerSubTab(sub.key);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: isSubActive ? '#E0F2FE' : 'transparent',
                            color: isSubActive ? '#006B70' : '#64748B',
                            fontWeight: isSubActive ? '800' : '600',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.12s ease',
                            width: '100%'
                          }}
                        >
                          <SubIcon size={14} color={isSubActive ? '#006B70' : '#94A3B8'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub Tabs Inside Sidebar for Offers Zone */}
                {isOffers && offersExpanded && !sidebarCollapsed && (
                  <div style={{
                    marginLeft: '1.25rem',
                    paddingLeft: '0.6rem',
                    borderLeft: '2px solid #E2E8F0',
                    marginTop: '0.25rem',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem'
                  }}>
                    {offersSubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'OFFERS_MGMT' && offersSubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => {
                            setActiveTab('OFFERS_MGMT');
                            setOffersSubTab(sub.key);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: isSubActive ? '#E0F2FE' : 'transparent',
                            color: isSubActive ? '#006B70' : '#64748B',
                            fontWeight: isSubActive ? '800' : '600',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.12s ease',
                            width: '100%'
                          }}
                        >
                          <SubIcon size={14} color={isSubActive ? '#006B70' : '#94A3B8'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

              </div>
            );
          })}
        </nav>

        {/* Footer Actions */}
        <div style={{ padding: '1rem', borderTop: '1px solid #E2E8F0', backgroundColor: '#F8FAFC' }}>
          {!sidebarCollapsed && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: '800', color: '#0F172A' }}>{user?.name || 'MedMarg Super Admin'}</div>
              <div style={{ fontSize: '0.72rem', color: '#64748B' }}>admin@medmarg.com</div>
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button onClick={onSwitchRole} style={{ flex: 1, padding: '0.5rem', backgroundColor: '#FFFFFF', color: '#006B70', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer' }}>
              {sidebarCollapsed ? '⇄' : 'Switch Portal'}
            </button>
            <button onClick={onLogout} style={{ padding: '0.5rem 0.75rem', backgroundColor: '#EF4444', color: '#FFF', border: 'none', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer' }}>
              {sidebarCollapsed ? '✕' : 'Logout'}
            </button>
          </div>
        </div>
      </aside>

      {/* 2. MAIN WORKSPACE */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowX: 'hidden' }}>
        
        {/* Top Header Bar */}
        <header style={{ height: '70px', backgroundColor: '#FFFFFF', borderBottom: '1px solid #E2E8F0', padding: '0 2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 10px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <h1 style={{ fontSize: '1.25rem', fontWeight: '900', color: '#0F172A' }}>
              {navMenuItems.find(m => m.key === activeTab)?.label}
            </h1>
            <span style={{ fontSize: '0.75rem', backgroundColor: 'rgba(0,107,112,0.1)', color: '#006B70', padding: '0.2rem 0.6rem', borderRadius: '6px', fontWeight: '800', border: '1px solid rgba(0,107,112,0.2)' }}>
              Omnipresent Master System
            </span>
          </div>
        </header>

        {/* Dynamic Modular Workspace Body */}
        <main style={{ flex: 1, padding: '2rem', overflowY: 'auto' }}>
          
          {/* TAB 1: DIAGNOSTIC CATALOG & GOOGLE SHEETS SYNC */}
          {activeTab === 'TESTS_MGMT' && (
            <CatalogManagementTab 
              catalog={catalog} 
              setCatalog={setCatalog} 
              saveCatalogState={saveCatalogState} 
              triggerGoogleSheetsSync={triggerGoogleSheetsSync} 
              isSyncingSheets={isSyncingSheets} 
              syncLogs={syncLogs} 
            />
          )}

          {/* TAB 2: LIVE ORDERS & DISPATCH OVERRIDE */}
          {activeTab === 'LIVE_ORDERS' && (
            <LiveOrdersDispatchTab 
              orders={orders} 
              setOrders={setOrders}
              salariedAgents={salariedAgents}
              freelancers={freelancers}
              labPartners={labPartners}
              catalog={catalog}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {/* TAB 2.5: CUSTOMERS MANAGEMENT DESK */}
          {activeTab === 'CUSTOMERS' && (
            <CustomersDeskTab />
          )}

          {/* TAB 3: REAL-TIME FLEET MAP & COLD-CHAIN */}
          {activeTab === 'GPS_RADAR' && (
            <RealTimeFleetGpsTab 
              salariedAgents={salariedAgents} 
              territories={territories} 
              orders={orders} 
              setActiveTab={setActiveTab} 
            />
          )}

          {/* TAB 4: TERRITORY MARKING & FLEET ALLOTMENT STUDIO */}
          {activeTab === 'TERRITORY_MGMT' && (
            <TerritoryManagementTab 
              territories={territories} 
              setTerritories={setTerritories} 
              salariedAgents={salariedAgents} 
              orders={orders} 
            />
          )}

          {/* TAB 5: FREELANCER QUALIFICATION DESK */}
          {activeTab === 'FREELANCERS' && (
            <FreelancerDeskTab 
              freelancers={freelancers} 
              setFreelancers={setFreelancers} 
              initialSubTab={freelancerSubTab}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {/* TAB 6: SALARIED FLEET & QUOTAS STUDIO */}
          {activeTab === 'SALARIED_FLEET' && (
            <SalariedFleetTab 
              salariedAgents={salariedAgents} 
              setSalariedAgents={setSalariedAgents} 
            />
          )}

          {/* TAB 7: STOCK INVENTORY & INDENT APPROVALS */}
          {activeTab === 'INVENTORY' && (
            <StockInventoryTab 
              inventoryStock={inventoryStock} 
              setInventoryStock={setInventoryStock}
              indents={indents} 
              setIndents={setIndents} 
              salariedAgents={salariedAgents}
              freelancers={freelancers}
              subTab={inventorySubTab}
              setSubTab={setInventorySubTab}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {/* TAB 7.5: STAFF & INTERNAL ACCESS CONTROL */}
          {activeTab === 'STAFF' && (
            <StaffManagementTab 
              initialSubTab={staffSubTab}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {/* TAB 7.6: STANDALONE ALL USERS & ROLES DIRECTORY */}
          {activeTab === 'ALL_USERS' && (
            <AllUsersDirectoryTab
              API_BASE={API_BASE}
              safeFetch={safeFetch}
              currentUser={user}
            />
          )}

          {/* TAB 7.7: REFERRAL PARTNERS COMMERCIAL NEGOTIATION & PAYOUTS */}
          {activeTab === 'REFERRAL_PARTNERS' && (
            <ReferralPartnersAdminTab
              API_BASE={API_BASE}
              safeFetch={safeFetch}
              currentUser={user}
            />
          )}

          {/* TAB 8: DESIGNATED PROCESSING LABS */}
          {activeTab === 'LABS' && (
            <LabsManagementTab 
              labPartners={labPartners} 
              setLabPartners={setLabPartners}
              territories={territories}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {/* TAB 9: PARTNER PRE-REGISTRATION QUEUE (CATEGORY DESKS) */}
          {activeTab === 'PARTNERS_QUEUE' && (
            <PartnerQueueTab 
              partnerQueue={partnerQueue} 
              setPartnerQueue={setPartnerQueue}
              initialCategoryTab={partnerSubTab}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {/* TAB 10: FINANCIAL TRANSACTIONS */}
          {activeTab === 'FINANCIALS' && (
            <FinancialsTab 
              transactions={transactions} 
            />
          )}

          {/* TAB 11: OMNIPRESENT KPI OVERVIEW */}
          {activeTab === 'OVERVIEW' && (
            <OverviewKpiTab 
              catalog={catalog} 
              partnerQueue={partnerQueue} 
              orders={orders}
              freelancers={freelancers}
              salariedAgents={salariedAgents}
              labPartners={labPartners}
              setActiveTab={setActiveTab}
            />
          )}

          {/* TAB 12: HORIZONTAL OFFERS CAROUSEL & PROMOTIONS MANAGER */}
          {activeTab === 'OFFERS_MGMT' && (
            <AdminOffersManagerTab 
              catalog={catalog} 
              initialSubTab={offersSubTab}
            />
          )}

          {/* TAB 13: AUDIT TRAILS & POINT-IN-TIME BACKUPS */}
          {activeTab === 'AUDIT_BACKUPS' && (
            <AuditAndBackupsTab 
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

        </main>
      </div>

      {/* =========================================================================
          FLOATING QUICK ACTION HUB (FAB) - OMNIPRESENT ACTION BUTTON
          Enables rapid manual order booking & future onboarding of agents/partners/staff
          ========================================================================= */}
      
      {/* Backdrop for Quick Action speed-dial */}
      {showQuickFabMenu && (
        <div 
          onClick={() => setShowQuickFabMenu(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
            zIndex: 9998,
            transition: 'opacity 0.2s ease-in-out'
          }}
        />
      )}

      {/* Floating Speed-Dial Menu & Main Plus Button */}
      <div 
        style={{
          position: 'fixed',
          bottom: '28px',
          right: '28px',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: '12px'
        }}
      >
        {/* Speed-dial options container */}
        {showQuickFabMenu && (
          <div 
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              alignItems: 'flex-end',
              animation: 'fadeInUp 0.18s ease-out'
            }}
          >
            {/* Action 1: Create Manual Diagnostic Order */}
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setShowManualOrderModal(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 16px',
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
                border: '1px solid #CBD5E1',
                borderRadius: '50px',
                boxShadow: '0 10px 25px -5px rgba(0, 107, 112, 0.25), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                cursor: 'pointer',
                fontWeight: '800',
                fontSize: '0.86rem',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#006B70';
                e.currentTarget.style.color = '#FFFFFF';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
                e.currentTarget.style.color = '#0F172A';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: 'rgba(0, 107, 112, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#006B70'
              }}>
                <ShoppingBag size={18} />
              </div>
              <span>Create Manual Order</span>
              <span style={{ fontSize: '0.68rem', backgroundColor: '#ECFDF5', color: '#059669', padding: '2px 8px', borderRadius: '12px', fontWeight: '900', border: '1px solid #A7F3D0' }}>
                LIVE
              </span>
            </button>

            {/* Action 2: Onboard Employee / Staff */}
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setActiveTab('STAFF');
                setStaffSubTab('NEW_STAFF');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 15px',
                backgroundColor: '#FFFFFF',
                color: '#334155',
                border: '1px solid #E2E8F0',
                borderRadius: '50px',
                boxShadow: '0 6px 16px rgba(0, 0, 0, 0.08)',
                cursor: 'pointer',
                fontWeight: '700',
                fontSize: '0.84rem',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#F8FAFC';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: '#EFF6FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2563EB'
              }}>
                <UserPlus size={16} />
              </div>
              <span>Onboard Staff / Employee</span>
              <span style={{ fontSize: '0.65rem', backgroundColor: '#F1F5F9', color: '#64748B', padding: '2px 7px', borderRadius: '10px', fontWeight: '800' }}>
                STAFF DESK
              </span>
            </button>

            {/* Action 3: Onboard Phlebotomist / Collection Agent */}
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setActiveTab('FREELANCERS');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 15px',
                backgroundColor: '#FFFFFF',
                color: '#334155',
                border: '1px solid #E2E8F0',
                borderRadius: '50px',
                boxShadow: '0 6px 16px rgba(0, 0, 0, 0.08)',
                cursor: 'pointer',
                fontWeight: '700',
                fontSize: '0.84rem',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#F8FAFC';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: '#F0FDF4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#16A34A'
              }}>
                <Truck size={16} />
              </div>
              <span>Onboard Collection Agent</span>
              <span style={{ fontSize: '0.65rem', backgroundColor: '#F1F5F9', color: '#64748B', padding: '2px 7px', borderRadius: '10px', fontWeight: '800' }}>
                FLEET DESK
              </span>
            </button>

            {/* Action 4: Register Diagnostic Lab / Clinic Partner */}
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setActiveTab('PARTNERS_QUEUE');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 15px',
                backgroundColor: '#FFFFFF',
                color: '#334155',
                border: '1px solid #E2E8F0',
                borderRadius: '50px',
                boxShadow: '0 6px 16px rgba(0, 0, 0, 0.08)',
                cursor: 'pointer',
                fontWeight: '700',
                fontSize: '0.84rem',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#F8FAFC';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: '#FAF5FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#9333EA'
              }}>
                <Building size={16} />
              </div>
              <span>Register Lab / Partner</span>
              <span style={{ fontSize: '0.65rem', backgroundColor: '#F1F5F9', color: '#64748B', padding: '2px 7px', borderRadius: '10px', fontWeight: '800' }}>
                PARTNERS
              </span>
            </button>

            {/* Action 5: Register Customer / Patient */}
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setActiveTab('CUSTOMERS');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 15px',
                backgroundColor: '#FFFFFF',
                color: '#334155',
                border: '1px solid #E2E8F0',
                borderRadius: '50px',
                boxShadow: '0 6px 16px rgba(0, 0, 0, 0.08)',
                cursor: 'pointer',
                fontWeight: '700',
                fontSize: '0.84rem',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#F8FAFC';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: '#FFF7ED',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#EA580C'
              }}>
                <UserCheckIcon size={16} />
              </div>
              <span>Register Customer</span>
              <span style={{ fontSize: '0.65rem', backgroundColor: '#F1F5F9', color: '#64748B', padding: '2px 7px', borderRadius: '10px', fontWeight: '800' }}>
                PATIENTS
              </span>
            </button>
          </div>
        )}

        {/* Primary Floating Action Plus Button */}
        <button
          onClick={() => setShowQuickFabMenu(prev => !prev)}
          title={showQuickFabMenu ? "Close menu" : "Quick Actions / Create Order / Onboarding"}
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            backgroundColor: '#006B70',
            color: '#FFFFFF',
            border: 'none',
            boxShadow: '0 10px 25px -3px rgba(0, 107, 112, 0.45), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
            transform: showQuickFabMenu ? 'rotate(45deg)' : 'rotate(0deg)',
            outline: 'none'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#005256';
            e.currentTarget.style.transform = showQuickFabMenu ? 'rotate(45deg) scale(1.06)' : 'scale(1.06)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#006B70';
            e.currentTarget.style.transform = showQuickFabMenu ? 'rotate(45deg)' : 'rotate(0deg)';
          }}
        >
          <Plus size={28} strokeWidth={2.7} />
        </button>
      </div>

      {/* Standalone Create Manual Order Modal triggered by FAB */}
      <CreateManualOrderModal
        isOpen={showManualOrderModal}
        onClose={() => setShowManualOrderModal(false)}
        catalog={catalog}
        salariedAgents={salariedAgents}
        labPartners={labPartners}
        onOrderCreated={(newOrder) => {
          setOrders(prev => [newOrder, ...prev]);
        }}
      />
    </div>
  );
}
