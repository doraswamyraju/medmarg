import React, { useState, useEffect, useCallback } from 'react';
import {
  Package,
  Navigation,
  Users,
  Briefcase,
  Boxes,
  FlaskConical,
  Building2,
  Sparkles,
  Upload,
  ChevronDown,
  ChevronRight,
  ShoppingBag,
  PackageCheck,
  Truck,
  ShieldCheck,
  Trash2,
  Bell,
  FileText,
  LogOut,
  RefreshCw,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { API_BASE, safeFetch } from '../data/apiConfig';
import { saveCatalogState } from '../data/catalogStore';

// Shared & Restricted Feature Tabs
import LiveOrdersDispatchTab from '../components/admin/LiveOrdersDispatchTab';
import RealTimeFleetGpsTab from '../components/admin/RealTimeFleetGpsTab';
import CustomersDeskTab from '../components/admin/CustomersDeskTab';
import FrontOfficeFreelancerRegisterTab from '../components/staff/FrontOfficeFreelancerRegisterTab';
import StockInventoryTab from '../components/admin/StockInventoryTab';
import CatalogManagementTab from '../components/admin/CatalogManagementTab';
import LabsManagementTab from '../components/admin/LabsManagementTab';
import AdminOffersManagerTab from '../components/admin/AdminOffersManagerTab';
import LabOrdersTab from '../components/lab/LabOrdersTab';

const TAB_META = {
  LIVE_ORDERS: { title: 'Orders & Dispatch', subtitle: 'Create bookings, assign phlebotomists & upload PDF test reports' },
  UPLOAD_REPORTS: { title: 'Upload PDF Reports', subtitle: 'Attach verified laboratory PDF reports for completed collections' },
  GPS_RADAR: { title: 'Live Fleet Tracking', subtitle: 'Real-time phlebotomist GPS status and doorstep collection progress' },
  CUSTOMERS: { title: 'Customers Directory', subtitle: 'Search and register care seekers for doorstep diagnostics' },
  REGISTER_FREELANCER: { title: 'Register Freelancer', subtitle: 'Onboard new freelance phlebotomists into Admin KYC queue' },
  INVENTORY: { title: 'Stock & Inventory', subtitle: 'Full stock management, GRN purchases, agent bags & indent approvals' },
  TESTS_MGMT: { title: 'Tests & Catalog', subtitle: 'Limited-time access to single tests, diagnostic profiles & health packages' },
  LABS: { title: 'Partner Labs', subtitle: 'Limited-time access to designated partner processing laboratories' },
  OFFERS_MGMT: { title: 'Offers Zone (View Only)', subtitle: 'Reference active promotional banners, promo codes & health drives' }
};

export default function StaffDashboard({ user, onSwitchRole, onLogout }) {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return localStorage.getItem('medmarg_foa_tab') || 'LIVE_ORDERS';
    } catch (e) {
      return 'LIVE_ORDERS';
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [inventorySubTab, setInventorySubTab] = useState('STOCK_KITS');
  const [inventoryExpanded, setInventoryExpanded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Live Operational State
  const [orders, setOrders] = useState([]);
  const [salariedAgents, setSalariedAgents] = useState([]);
  const [freelancers, setFreelancers] = useState([]);
  const [inventoryStock, setInventoryStock] = useState([]);
  const [indents, setIndents] = useState([]);
  const [labPartners, setLabPartners] = useState([
    { id: 'LAB-01', name: 'MedMarg Central Processing Lab', type: 'Primary Processing Hub', city: 'Tirupati (Central)', status: 'ACTIVE' }
  ]);
  const [catalog, setCatalog] = useState({ tests: [], profiles: [], packages: [] });
  const [labSamples, setLabSamples] = useState([]);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [syncLogs, setSyncLogs] = useState([]);

  // Super Admin Controlled Limited-Time Access (Tests & Labs)
  const [staffAccess, setStaffAccess] = useState({
    testsAllowedNow: true,
    labsAllowedNow: true,
    testsExpiresAt: '',
    labsExpiresAt: ''
  });

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    try {
      localStorage.setItem('medmarg_foa_tab', nextTab);
    } catch (e) {}
  };

  const loadLabQueue = useCallback(() => {
    safeFetch(`${API_BASE}/api/v1/lab/queue`, {}, 6000)
      .then(r => r.json())
      .then(d => {
        if (d && Array.isArray(d.samples)) setLabSamples(d.samples);
      })
      .catch(() => {});
  }, []);

  const loadAllLiveData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [ordRes, fleetRes, flRes, invRes, indRes, labRes, accRes] = await Promise.all([
        safeFetch(`${API_BASE}/api/v1/admin/orders`, {}, 6000).then(r => r.json()).catch(() => ({})),
        safeFetch(`${API_BASE}/api/v1/admin/fleet`, {}, 6000).then(r => r.json()).catch(() => ({})),
        safeFetch(`${API_BASE}/api/v1/admin/freelancers`, {}, 6000).then(r => r.json()).catch(() => ({})),
        safeFetch(`${API_BASE}/api/v1/admin/inventory`, {}, 6000).then(r => r.json()).catch(() => ({})),
        safeFetch(`${API_BASE}/api/v1/admin/indents`, {}, 6000).then(r => r.json()).catch(() => ({})),
        safeFetch(`${API_BASE}/api/v1/admin/labs`, {}, 6000).then(r => r.json()).catch(() => ({})),
        safeFetch(`${API_BASE}/api/v1/admin/settings/staff-access`, {}, 6000).then(r => r.json()).catch(() => ({}))
      ]);
      if (ordRes?.orders) setOrders(ordRes.orders);
      if (fleetRes?.fleet) setSalariedAgents(fleetRes.fleet);
      if (flRes?.freelancers) setFreelancers(flRes.freelancers);
      if (invRes?.inventory) setInventoryStock(invRes.inventory);
      if (indRes?.indents) setIndents(indRes.indents);
      if (labRes?.labs && labRes.labs.length > 0) setLabPartners(labRes.labs);
      if (accRes?.success && accRes.access) setStaffAccess(accRes.access);
      loadLabQueue();
    } finally {
      setIsRefreshing(false);
    }
  }, [loadLabQueue]);

  useEffect(() => {
    loadAllLiveData();

    Promise.all([
      safeFetch(`${API_BASE}/api/v1/catalog/packages`, {}, 8000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/catalog/profiles`, {}, 8000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/catalog/tests?limit=5000`, {}, 10000).then(r => r.json()).catch(() => ({}))
    ]).then(([pkgs, profs, tsts]) => {
      setCatalog({
        packages: pkgs?.packages || [],
        profiles: profs?.profiles || [],
        tests: tsts?.tests || []
      });
    });
  }, [loadAllLiveData]);

  useEffect(() => {
    if (activeTab === 'TESTS_MGMT' && !staffAccess.testsAllowedNow) {
      handleTabChange('LIVE_ORDERS');
    } else if (activeTab === 'LABS' && !staffAccess.labsAllowedNow) {
      handleTabChange('LIVE_ORDERS');
    }
  }, [activeTab, staffAccess]);

  const triggerGoogleSheetsSync = () => {
    setIsSyncingSheets(true);
    setTimeout(() => {
      setIsSyncingSheets(false);
      setSyncLogs(prev => [{ timestamp: new Date().toLocaleTimeString(), action: 'Front Office catalog sync completed', status: 'SUCCESS' }, ...prev]);
    }, 1000);
  };

  const totalCatalogItems = (catalog.tests?.length || 0) + (catalog.profiles?.length || 0) + (catalog.packages?.length || 0);
  const currentMeta = TAB_META[activeTab] || TAB_META.LIVE_ORDERS;
  const userInitial = (user?.name || 'F').trim().charAt(0).toUpperCase();

  // STRICT FRONT OFFICE ASSISTANT SIDEBAR MENU (Only permitted modules!)
  const navMenuItems = [
    { key: 'LIVE_ORDERS', label: 'Orders', icon: Package, badge: `${orders.length}`, category: 'OPERATIONS' },
    { key: 'UPLOAD_REPORTS', label: 'Upload PDF Reports', icon: Upload, badge: `${labSamples.length}`, category: 'OPERATIONS' },
    { key: 'GPS_RADAR', label: 'Tracking', icon: Navigation, badge: 'Live', category: 'OPERATIONS' },
    { key: 'CUSTOMERS', label: 'Customers', icon: Users, category: 'OPERATIONS' },

    { key: 'REGISTER_FREELANCER', label: 'Add Freelancer', icon: Briefcase, badge: 'Intake', category: 'LOGISTICS & STOCK' },
    { key: 'INVENTORY', label: 'Inventory', icon: Boxes, badge: `${indents.filter(i => i.status === 'PENDING_APPROVAL').length || ''}` || null, category: 'LOGISTICS & STOCK' },

    ...(staffAccess.testsAllowedNow ? [{ key: 'TESTS_MGMT', label: 'Tests Catalog', icon: FlaskConical, badge: `${totalCatalogItems}`, category: 'LIMITED ACCESS' }] : []),
    ...(staffAccess.labsAllowedNow ? [{ key: 'LABS', label: 'Partner Labs', icon: Building2, badge: `${labPartners.length}`, category: 'LIMITED ACCESS' }] : []),

    { key: 'OFFERS_MGMT', label: 'Offers Zone', icon: Sparkles, badge: 'View', category: 'PROMOTIONS' }
  ];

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

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#EDF2F7', color: '#0F172A', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* HIGH-CONTRAST DEEP EMERALD-SLATE SIDEBAR */}
      <aside style={{
        width: sidebarCollapsed ? '78px' : '268px',
        background: 'linear-gradient(180deg, #06292B 0%, #0A3C3F 52%, #072629 100%)',
        color: '#E2E8F0',
        borderRight: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease',
        position: 'sticky',
        top: 0,
        height: '100vh',
        zIndex: 100,
        boxShadow: '6px 0 28px rgba(6, 41, 43, 0.22)',
        flexShrink: 0
      }}>
        {/* Brand Header */}
        <div style={{
          padding: '1.15rem 1.05rem',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarCollapsed ? 'center' : 'space-between',
          gap: '0.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
            <div style={{
              backgroundColor: '#FFFFFF',
              padding: '5px 8px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              flexShrink: 0
            }}>
              <img src="/logo.png" alt="MedMarg" style={{ height: '24px', objectFit: 'contain' }} />
            </div>
            {!sidebarCollapsed && (
              <div style={{ minWidth: 0 }}>
                <span style={{
                  fontSize: '0.64rem',
                  backgroundColor: '#FBBF24',
                  color: '#06292B',
                  padding: '0.14rem 0.48rem',
                  borderRadius: '5px',
                  fontWeight: '900',
                  letterSpacing: '0.05em',
                  display: 'inline-block'
                }}>
                  FRONT OFFICE
                </span>
                <div style={{ fontSize: '0.77rem', color: '#99F6E4', fontWeight: '700', marginTop: '0.15rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Assistant Console
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              onClick={() => setSidebarCollapsed(true)}
              title="Collapse Sidebar"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', color: '#99F6E4', cursor: 'pointer', padding: '0.32rem', display: 'flex' }}
            >
              <PanelLeftClose size={15} />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div style={{ padding: '0.6rem 0', display: 'flex', justifyContent: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <button
              onClick={() => setSidebarCollapsed(false)}
              title="Expand Sidebar"
              style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', color: '#FBBF24', cursor: 'pointer', padding: '0.35rem', display: 'flex' }}
            >
              <PanelLeftOpen size={16} />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav style={{ flex: 1, padding: '0.75rem 0.7rem', display: 'flex', flexDirection: 'column', gap: '0.22rem', overflowY: 'auto' }}>
          {navMenuItems.map((item, idx) => {
            const IconComp = item.icon;
            const isInventory = item.key === 'INVENTORY';
            const isActive = activeTab === item.key;
            const prevCategory = idx > 0 ? navMenuItems[idx - 1].category : null;
            const showCategoryHeader = !sidebarCollapsed && item.category && item.category !== prevCategory;

            return (
              <div key={item.key} style={{ display: 'flex', flexDirection: 'column' }}>
                {showCategoryHeader && (
                  <div style={{
                    fontSize: '0.63rem',
                    fontWeight: '900',
                    color: 'rgba(153, 246, 228, 0.55)',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    padding: idx === 0 ? '0.25rem 0.65rem 0.3rem' : '0.85rem 0.65rem 0.3rem'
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
                    } else {
                      handleTabChange(item.key);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.72rem',
                    padding: '0.64rem 0.8rem',
                    borderRadius: '11px',
                    border: isActive ? '1px solid rgba(94, 234, 212, 0.35)' : '1px solid transparent',
                    borderLeft: isActive && !sidebarCollapsed ? '3px solid #FBBF24' : '1px solid transparent',
                    background: isActive
                      ? 'linear-gradient(135deg, rgba(13, 148, 136, 0.92) 0%, rgba(0, 107, 112, 0.95) 100%)'
                      : 'transparent',
                    color: isActive ? '#FFFFFF' : '#CBD5E1',
                    fontWeight: isActive ? '800' : '600',
                    fontSize: '0.83rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                    boxShadow: isActive ? '0 6px 16px rgba(0, 0, 0, 0.24)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <IconComp size={17} color={isActive ? '#FDE047' : '#5EEAD4'} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                  {!sidebarCollapsed && !!item.badge && (
                    <span style={{
                      fontSize: '0.65rem',
                      backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)',
                      color: isActive ? '#FFFFFF' : '#99F6E4',
                      padding: '0.12rem 0.45rem',
                      borderRadius: '6px',
                      fontWeight: '800',
                      flexShrink: 0
                    }}>
                      {item.badge}
                    </span>
                  )}
                  {!sidebarCollapsed && isInventory && (
                    <span style={{ color: isActive ? '#FFFFFF' : '#94A3B8', display: 'flex' }}>
                      {inventoryExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </span>
                  )}
                </button>

                {/* Inventory Sub-Tabs */}
                {isInventory && inventoryExpanded && !sidebarCollapsed && (
                  <div style={{
                    marginLeft: '1.15rem',
                    paddingLeft: '0.65rem',
                    borderLeft: '2px solid rgba(94, 234, 212, 0.25)',
                    marginTop: '0.28rem',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.18rem'
                  }}>
                    {inventorySubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'INVENTORY' && inventorySubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => { handleTabChange('INVENTORY'); setInventorySubTab(sub.key); }}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '0.55rem',
                            padding: '0.44rem 0.7rem', borderRadius: '8px', border: 'none',
                            backgroundColor: isSubActive ? 'rgba(251, 191, 36, 0.16)' : 'transparent',
                            color: isSubActive ? '#FDE047' : '#CBD5E1',
                            fontWeight: isSubActive ? '800' : '600', fontSize: '0.76rem', cursor: 'pointer', textAlign: 'left', width: '100%'
                          }}
                        >
                          <SubIcon size={13} color={isSubActive ? '#FDE047' : '#5EEAD4'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                          {sub.badge && (
                            <span style={{ fontSize: '0.63rem', backgroundColor: sub.badgeColor || '#14B8A6', color: '#FFF', padding: '0.08rem 0.36rem', borderRadius: '6px', fontWeight: '800' }}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Elevated Operator Card */}
        <div style={{ padding: '0.85rem', borderTop: '1px solid rgba(255,255,255,0.1)', backgroundColor: 'rgba(0,0,0,0.22)' }}>
          {!sidebarCollapsed ? (
            <div style={{ backgroundColor: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', padding: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div style={{
                  width: '34px', height: '34px', borderRadius: '50%',
                  background: 'linear-gradient(135deg, #14B8A6, #FBBF24)',
                  color: '#06292B', fontWeight: '900', fontSize: '0.88rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                  {userInitial}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.name || 'Front Office Assistant'}
                  </div>
                  <div style={{ fontSize: '0.69rem', color: '#99F6E4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.email || 'staff@medmarg.com'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.68rem' }}>
                <button
                  onClick={onSwitchRole}
                  style={{ flex: 1, padding: '0.44rem 0.5rem', backgroundColor: 'rgba(255,255,255,0.1)', color: '#E2E8F0', border: '1px solid rgba(255,255,255,0.18)', borderRadius: '8px', fontSize: '0.72rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  Switch Portal
                </button>
                <button
                  onClick={onLogout}
                  style={{ flex: 1, padding: '0.44rem 0.5rem', backgroundColor: '#EF4444', color: '#FFFFFF', border: 'none', borderRadius: '8px', fontSize: '0.72rem', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}
                >
                  <LogOut size={12} /> Logout
                </button>
              </div>
            </div>
          ) : (
            <button onClick={onLogout} title="Logout" style={{ width: '100%', padding: '0.52rem', backgroundColor: '#EF4444', color: '#FFF', border: 'none', borderRadius: '9px', cursor: 'pointer', display: 'flex', justifyContent: 'center' }}>
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>

      {/* RIGHT MAIN AREA (STICKY TOP CONTEXT BAR + CONTRASTED WORKSPACE) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Crisp Elevated Top Context Header */}
        <header style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #CBD5E1',
          padding: '0.85rem 1.75rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#006B70', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Front Office Desk
              </span>
              <span style={{ color: '#CBD5E1' }}>/</span>
              <h1 style={{ margin: 0, fontSize: '1.08rem', fontWeight: '900', color: '#0F172A' }}>
                {currentMeta.title}
              </h1>
            </div>
            <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '0.1rem' }}>
              {currentMeta.subtitle}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span style={{
              fontSize: '0.72rem', fontWeight: '800',
              backgroundColor: '#ECFDF5', color: '#047857',
              border: '1px solid #A7F3D0', padding: '0.32rem 0.65rem',
              borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
            }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#10B981', display: 'inline-block' }} />
              Live Operations
            </span>
            <button
              onClick={loadAllLiveData}
              disabled={isRefreshing}
              style={{
                padding: '0.45rem 0.85rem', borderRadius: '9px',
                border: '1px solid #CBD5E1', backgroundColor: '#F8FAFC',
                color: '#334155', fontWeight: '800', fontSize: '0.77rem',
                cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
              }}
            >
              <RefreshCw size={13} /> {isRefreshing ? 'Syncing...' : 'Refresh'}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main style={{ flex: 1, padding: '1.5rem 1.75rem', overflowY: 'auto', minWidth: 0 }}>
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
              restrictExportEditDelete={true}
              currentUserName={user?.name || 'Front Office Assistant'}
            />
          )}

          {activeTab === 'UPLOAD_REPORTS' && (
            <LabOrdersTab
              orders={labSamples}
              currentUserName={user?.name || 'Front Office Assistant'}
              onRefresh={loadLabQueue}
              onResultsUpdated={(id, rep) => {
                setLabSamples(prev => prev.map(s => s.id === id ? { ...s, status: 'REPORT_READY', reportPdfUrl: rep.pdfUrl, uploadedReportFileName: rep.fileName || s.uploadedReportFileName } : s));
                setOrders(prev => prev.map(o => o.id === id ? { ...o, status: 'REPORT_READY', reportPdfUrl: rep.pdfUrl, uploadedReportFileName: rep.fileName || o.uploadedReportFileName } : o));
              }}
            />
          )}

          {activeTab === 'GPS_RADAR' && (
            <RealTimeFleetGpsTab
              territories={[]}
              orders={orders}
              salariedAgents={salariedAgents}
              setActiveTab={handleTabChange}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
              hideTerritories={true}
            />
          )}

          {activeTab === 'CUSTOMERS' && (
            <CustomersDeskTab hideDossier={true} />
          )}

          {activeTab === 'REGISTER_FREELANCER' && (
            <FrontOfficeFreelancerRegisterTab API_BASE={API_BASE} safeFetch={safeFetch} />
          )}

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

          {activeTab === 'TESTS_MGMT' && staffAccess.testsAllowedNow && (
            <CatalogManagementTab
              catalog={catalog}
              setCatalog={setCatalog}
              saveCatalogState={saveCatalogState}
              triggerGoogleSheetsSync={triggerGoogleSheetsSync}
              isSyncingSheets={isSyncingSheets}
              syncLogs={syncLogs}
            />
          )}

          {activeTab === 'LABS' && staffAccess.labsAllowedNow && (
            <LabsManagementTab
              labPartners={labPartners}
              setLabPartners={setLabPartners}
              territories={[]}
              API_BASE={API_BASE}
              safeFetch={safeFetch}
            />
          )}

          {activeTab === 'OFFERS_MGMT' && (
            <AdminOffersManagerTab
              catalog={catalog}
              readOnly={true}
            />
          )}
        </main>
      </div>
    </div>
  );
}
