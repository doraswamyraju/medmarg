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
  LogOut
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

  // Load live backend data on mount
  useEffect(() => {
    Promise.all([
      safeFetch(`${API_BASE}/api/v1/admin/orders`, {}, 6000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/admin/fleet`, {}, 6000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/admin/freelancers`, {}, 6000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/admin/inventory`, {}, 6000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/admin/indents`, {}, 6000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/admin/labs`, {}, 6000).then(r => r.json()).catch(() => ({})),
      safeFetch(`${API_BASE}/api/v1/admin/settings/staff-access`, {}, 6000).then(r => r.json()).catch(() => ({}))
    ]).then(([ordRes, fleetRes, flRes, invRes, indRes, labRes, accRes]) => {
      if (ordRes?.orders) setOrders(ordRes.orders);
      if (fleetRes?.fleet) setSalariedAgents(fleetRes.fleet);
      if (flRes?.freelancers) setFreelancers(flRes.freelancers);
      if (invRes?.inventory) setInventoryStock(invRes.inventory);
      if (indRes?.indents) setIndents(indRes.indents);
      if (labRes?.labs && labRes.labs.length > 0) setLabPartners(labRes.labs);
      if (accRes?.success && accRes.access) {
        setStaffAccess(accRes.access);
      }
    });

    loadLabQueue();

    // Load live catalog (Tests, Profiles, Packages)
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
  }, [loadLabQueue]);

  // If limited-time Tests/Labs access was revoked by Admin, redirect back to Orders cleanly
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

  // STRICT FRONT OFFICE ASSISTANT SIDEBAR MENU (Only permitted modules!)
  const navMenuItems = [
    { key: 'LIVE_ORDERS', label: 'Orders', icon: Package, badge: `${orders.length}`, category: 'OPERATIONS' },
    { key: 'UPLOAD_REPORTS', label: 'Upload PDF Reports', icon: Upload, badge: `${labSamples.length}`, category: 'OPERATIONS' },
    { key: 'GPS_RADAR', label: 'Tracking', icon: Navigation, badge: 'Live GPS', category: 'OPERATIONS' },
    { key: 'CUSTOMERS', label: 'Customers', icon: Users, category: 'OPERATIONS' },

    { key: 'REGISTER_FREELANCER', label: 'Register Freelancer', icon: Briefcase, badge: 'Intake Only', category: 'LOGISTICS & STOCK' },
    { key: 'INVENTORY', label: 'Inventory', icon: Boxes, badge: `${indents.filter(i => i.status === 'PENDING_APPROVAL').length || ''}` || null, category: 'LOGISTICS & STOCK' },

    ...(staffAccess.testsAllowedNow ? [{ key: 'TESTS_MGMT', label: 'Tests', icon: FlaskConical, badge: `${totalCatalogItems}`, category: 'LIMITED ACCESS' }] : []),
    ...(staffAccess.labsAllowedNow ? [{ key: 'LABS', label: 'Labs', icon: Building2, badge: `${labPartners.length}`, category: 'LIMITED ACCESS' }] : []),

    { key: 'OFFERS_MGMT', label: 'Offers Zone', icon: Sparkles, badge: 'View Only', category: 'PROMOTIONS' }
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
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#F8FAFC', color: '#0F172A', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* COLLAPSIBLE LEFT SIDEBAR */}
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
        boxShadow: '4px 0 20px rgba(0,0,0,0.03)',
        flexShrink: 0
      }}>
        {/* Brand Header */}
        <div style={{ padding: '1.2rem', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: sidebarCollapsed ? 'center' : 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
            <div style={{ backgroundColor: '#F8FAFC', padding: '4px 8px', borderRadius: '10px', display: 'flex', alignItems: 'center', border: '1px solid #E2E8F0' }}>
              <img src="/logo.png" alt="MedMarg" style={{ height: '26px', objectFit: 'contain' }} />
            </div>
            {!sidebarCollapsed && (
              <div>
                <span style={{ fontSize: '0.67rem', backgroundColor: '#CCFBF1', color: '#0F766E', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: '900', display: 'block', width: 'fit-content' }}>
                  FRONT OFFICE
                </span>
                <span style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: '700' }}>Assistant Desk</span>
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

        {/* Navigation Links */}
        <nav style={{ flex: 1, padding: '0.85rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', overflowY: 'auto' }}>
          {navMenuItems.map((item, idx) => {
            const IconComp = item.icon;
            const isInventory = item.key === 'INVENTORY';
            const isActive = activeTab === item.key;
            const prevCategory = idx > 0 ? navMenuItems[idx - 1].category : null;
            const showCategoryHeader = !sidebarCollapsed && item.category && item.category !== prevCategory;

            return (
              <div key={item.key} style={{ display: 'flex', flexDirection: 'column' }}>
                {showCategoryHeader && (
                  <div style={{ fontSize: '0.65rem', fontWeight: '900', color: '#94A3B8', letterSpacing: '0.08em', textTransform: 'uppercase', padding: '0.7rem 0.6rem 0.3rem' }}>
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
                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.62rem 0.85rem', borderRadius: '10px', border: 'none',
                    backgroundColor: isActive ? '#006B70' : 'transparent',
                    color: isActive ? '#FFFFFF' : '#475569',
                    fontWeight: isActive ? '800' : '600', fontSize: '0.84rem',
                    cursor: 'pointer', textAlign: 'left', width: '100%',
                    justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                    boxShadow: isActive ? '0 4px 12px rgba(0, 107, 112, 0.22)' : 'none'
                  }}
                >
                  <IconComp size={17} color={isActive ? '#FBBF24' : '#64748B'} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                  {!sidebarCollapsed && !!item.badge && (
                    <span style={{ fontSize: '0.66rem', backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : '#F1F5F9', color: isActive ? '#FFFFFF' : '#475569', padding: '0.12rem 0.4rem', borderRadius: '6px', fontWeight: '800' }}>
                      {item.badge}
                    </span>
                  )}
                  {!sidebarCollapsed && isInventory && (
                    <span style={{ color: isActive ? '#FFFFFF' : '#94A3B8' }}>
                      {inventoryExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </span>
                  )}
                </button>

                {/* Inventory Sub-Tabs */}
                {isInventory && inventoryExpanded && !sidebarCollapsed && (
                  <div style={{ marginLeft: '1.2rem', paddingLeft: '0.6rem', borderLeft: '2px solid #E2E8F0', marginTop: '0.25rem', marginBottom: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    {inventorySubMenuItems.map(sub => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeTab === 'INVENTORY' && inventorySubTab === sub.key;
                      return (
                        <button
                          key={sub.key}
                          onClick={() => { handleTabChange('INVENTORY'); setInventorySubTab(sub.key); }}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '0.55rem',
                            padding: '0.42rem 0.7rem', borderRadius: '8px', border: 'none',
                            backgroundColor: isSubActive ? '#E0F2FE' : 'transparent',
                            color: isSubActive ? '#006B70' : '#64748B',
                            fontWeight: isSubActive ? '800' : '600', fontSize: '0.77rem', cursor: 'pointer', textAlign: 'left', width: '100%'
                          }}
                        >
                          <SubIcon size={13} color={isSubActive ? '#006B70' : '#94A3B8'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub.label}</span>
                          {sub.badge && (
                            <span style={{ fontSize: '0.64rem', backgroundColor: sub.badgeColor || '#006B70', color: '#FFF', padding: '0.08rem 0.35rem', borderRadius: '6px', fontWeight: '800' }}>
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

        {/* Bottom User Profile + Switch Portal / Logout (moved from Topbar) */}
        <div style={{ padding: '0.95rem', borderTop: '1px solid #E2E8F0', backgroundColor: '#F8FAFC' }}>
          {!sidebarCollapsed ? (
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: '800', color: '#0F172A' }}>{user?.name || 'Front Office Assistant'}</div>
              <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.1rem' }}>{user?.email || 'staff@medmarg.com'}</div>
              <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.65rem' }}>
                <button onClick={onSwitchRole} style={{ flex: 1, padding: '0.45rem 0.6rem', backgroundColor: '#FFFFFF', color: '#334155', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer' }}>
                  Switch Portal
                </button>
                <button onClick={onLogout} style={{ flex: 1, padding: '0.45rem 0.6rem', backgroundColor: '#EF4444', color: '#FFFFFF', border: 'none', borderRadius: '8px', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                  <LogOut size={12} /> Logout
                </button>
              </div>
            </div>
          ) : (
            <button onClick={onLogout} title="Logout" style={{ width: '100%', padding: '0.5rem', backgroundColor: '#EF4444', color: '#FFF', border: 'none', borderRadius: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'center' }}>
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT WORKSPACE */}
      <main style={{ flex: 1, padding: '1.75rem 2rem', overflowY: 'auto', minWidth: 0 }}>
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
  );
}
