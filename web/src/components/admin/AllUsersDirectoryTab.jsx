import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  ShieldCheck,
  Search,
  RefreshCw,
  KeyRound,
  UserCog,
  AlertTriangle,
  CheckCircle2,
  Ban,
  GitMerge,
  Mail,
  Phone,
  X
} from 'lucide-react';

const ROLE_OPTIONS = [
  { value: 'PATIENT', label: 'Patient / Customer', color: '#0284C7', bg: '#E0F2FE' },
  { value: 'STAFF', label: 'MedMarg Staff', color: '#7C3AED', bg: '#F3E8FF' },
  { value: 'SALARIED_AGENT', label: 'Salaried Phlebotomist', color: '#0D9488', bg: '#CCFBF1' },
  { value: 'FREELANCER_AGENT', label: 'Freelance Phlebotomist', color: '#D97706', bg: '#FEF3C7' },
  { value: 'DOCTOR', label: 'Doctor / Clinic Partner', color: '#059669', bg: '#D1FAE5' },
  { value: 'DIAGNOSTIC_LAB', label: 'Diagnostic Lab Partner', color: '#2563EB', bg: '#DBEAFE' },
  { value: 'SCAN_CENTER', label: 'Scan / Radiology Center', color: '#4F46E5', bg: '#E0E7FF' },
  { value: 'PHARMACY', label: 'Pharmacy Partner', color: '#EA580C', bg: '#FFEDD5' },
  { value: 'REFERRAL_PARTNER', label: 'Referral Partner (Lab Referrals)', color: '#0F766E', bg: '#CCFBF1' },
  { value: 'ADMIN', label: 'Super Admin', color: '#B91C1C', bg: '#FEE2E2' }
];

const STAFF_SUB_ROLES = [
  { value: 'HOME_COLLECTION_INCHARGE', label: 'Home Collection In-Charge' },
  { value: 'RECEPTIONIST', label: 'Front Desk Receptionist' },
  { value: 'LAB_ASSISTANT', label: 'Lab Assistant / Patho-Tech' },
  { value: 'STORE_INVENTORY_MANAGER', label: 'Store & Inventory Manager' },
  { value: 'BILLING_ACCOUNTS', label: 'Billing & Accounts' }
];

const PROVIDER_BADGES = {
  google: { label: 'Google', bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' },
  apple: { label: 'Apple', bg: '#F1F5F9', color: '#0F172A', border: '#CBD5E1' },
  password: { label: 'Email / Password', bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE' },
  admin_created: { label: 'Admin Created', bg: '#F5F3FF', color: '#6D28D9', border: '#DDD6FE' },
  self_signup: { label: 'Self Signup', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' },
  partner_signup: { label: 'Partner Inquiry', bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' }
};

function getRoleMeta(role) {
  return ROLE_OPTIONS.find(r => r.value === role) || { value: role, label: role, color: '#475569', bg: '#F1F5F9' };
}

export default function AllUsersDirectoryTab({ API_BASE, safeFetch, currentUser }) {
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    totalUsers: 0,
    duplicateGroupsCount: 0,
    googleUsers: 0,
    appleUsers: 0,
    passwordUsers: 0,
    roleCounts: {}
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [providerFilter, setProviderFilter] = useState('ALL');

  // Role Change Modal
  const [roleModalUser, setRoleModalUser] = useState(null);
  const [selectedNewRole, setSelectedNewRole] = useState('PATIENT');
  const [selectedStaffSubRole, setSelectedStaffSubRole] = useState('HOME_COLLECTION_INCHARGE');
  const [organizationInput, setOrganizationInput] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  // Set Password Modal
  const [passwordModalUser, setPasswordModalUser] = useState(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Duplicate Merge State
  const [merging, setMerging] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const fetchAllUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/admin/all-users`);
      const data = await res.json();
      if (data && data.success) {
        setUsers(data.users || []);
        setSummary(data.summary || { totalUsers: 0, duplicateGroupsCount: 0, googleUsers: 0, appleUsers: 0, passwordUsers: 0, roleCounts: {} });
      } else {
        setError(data?.error || 'Failed to load unified user directory.');
      }
    } catch (err) {
      setError('Unable to reach server to load All Users Directory.');
    } finally {
      setLoading(false);
    }
  }, [API_BASE, safeFetch]);

  useEffect(() => {
    fetchAllUsers();
  }, [fetchAllUsers]);

  const openRoleModal = (u) => {
    setRoleModalUser(u);
    setSelectedNewRole(u.role || 'PATIENT');
    setSelectedStaffSubRole(u.staffSubRole || 'HOME_COLLECTION_INCHARGE');
    setOrganizationInput(u.organization || '');
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!roleModalUser) return;
    setSavingRole(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/admin/all-users/${encodeURIComponent(roleModalUser.id)}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedNewRole,
          email: roleModalUser.email,
          phone: roleModalUser.phone,
          staffSubRole: selectedNewRole === 'STAFF' ? selectedStaffSubRole : null,
          organization: organizationInput.trim() || undefined,
          actor: currentUser?.name || 'Super Admin'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRoleModalUser(null);
        showToast(`✅ Updated ${roleModalUser.name} to ${getRoleMeta(selectedNewRole).label}`);
        await fetchAllUsers();
      } else {
        alert(data?.error || 'Failed to update role.');
      }
    } catch (err) {
      alert('Network error while updating role.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (!passwordModalUser) return;
    if (newPasswordInput.trim().length < 6) {
      alert('Password must be at least 6 characters long.');
      return;
    }
    setSavingPassword(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/admin/all-users/${encodeURIComponent(passwordModalUser.id)}/set-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newPassword: newPasswordInput.trim(),
          email: passwordModalUser.email,
          phone: passwordModalUser.phone,
          actor: currentUser?.name || 'Super Admin'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPasswordModalUser(null);
        setNewPasswordInput('');
        showToast(`🔑 Password linked for ${passwordModalUser.name}. They can now sign in with Email/Password or Google.`);
        await fetchAllUsers();
      } else {
        alert(data?.error || 'Failed to set password.');
      }
    } catch (err) {
      alert('Network error while setting password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleStatus = async (u) => {
    const isSuspended = String(u.status || '').toUpperCase() === 'SUSPENDED';
    const nextStatus = isSuspended ? 'Active' : 'SUSPENDED';
    if (!window.confirm(`${isSuspended ? 'Reactivate' : 'Suspend'} account for ${u.name} (${u.email || u.phone})?`)) {
      return;
    }
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/admin/all-users/${encodeURIComponent(u.id)}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          email: u.email,
          phone: u.phone,
          actor: currentUser?.name || 'Super Admin'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`${nextStatus === 'SUSPENDED' ? '⛔ Suspended' : '✅ Reactivated'} ${u.name}`);
        await fetchAllUsers();
      } else {
        alert(data?.error || 'Failed to update status.');
      }
    } catch (err) {
      alert('Network error while updating user status.');
    }
  };

  const handleMergeDuplicates = async () => {
    if (!window.confirm('Safely merge any duplicate records sharing the same email or phone across Users, Customers, Staff & Freelancers? Highest-privilege role and all login methods will be preserved.')) {
      return;
    }
    setMerging(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/admin/all-users/merge-duplicates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: currentUser?.name || 'Super Admin' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`✅ ${data.message}`);
        await fetchAllUsers();
      } else {
        alert(data?.error || 'Failed to merge duplicates.');
      }
    } catch (err) {
      alert('Network error while merging duplicates.');
    } finally {
      setMerging(false);
    }
  };

  const filteredUsers = users.filter(u => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (providerFilter !== 'ALL' && !(u.authProviders || []).includes(providerFilter)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hit = (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.id || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.organization || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, #0F172A 0%, #006B70 100%)',
        borderRadius: '16px',
        padding: '1.4rem 1.6rem',
        color: '#FFFFFF',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        boxShadow: '0 8px 24px rgba(0, 107, 112, 0.18)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
            <ShieldCheck size={20} color="#5EEAD4" />
            <span style={{ fontSize: '0.75rem', fontWeight: '800', letterSpacing: '0.08em', color: '#99F6E4', textTransform: 'uppercase' }}>
              Unified Identity & Access Control
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900' }}>All Users & Roles Directory</h2>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: '#CBD5E1' }}>
            Single source of truth for all Patients, Staff, Agents, Doctors, Labs, Partners & Admins — across Google, Apple & Email/Password.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            onClick={handleMergeDuplicates}
            disabled={merging}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.6rem 1rem',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.28)',
              backgroundColor: summary.duplicateGroupsCount > 0 ? '#F59E0B' : 'rgba(255,255,255,0.12)',
              color: '#FFFFFF',
              fontWeight: '700',
              fontSize: '0.82rem',
              cursor: 'pointer'
            }}
          >
            <GitMerge size={15} />
            {merging ? 'Merging...' : `Merge & Unify Duplicates${summary.duplicateGroupsCount > 0 ? ` (${summary.duplicateGroupsCount})` : ''}`}
          </button>

          <button
            onClick={fetchAllUsers}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.6rem 1rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#FFFFFF',
              color: '#006B70',
              fontWeight: '800',
              fontSize: '0.82rem',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div style={{
          padding: '0.85rem 1.1rem',
          borderRadius: '12px',
          backgroundColor: '#ECFDF5',
          border: '1px solid #6EE7B7',
          color: '#065F46',
          fontWeight: '700',
          fontSize: '0.86rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span>{toast}</span>
          <button onClick={() => setToast('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
        {[
          { label: 'Total Unique Users', value: summary.totalUsers, color: '#006B70', bg: '#F0FDFA' },
          { label: 'Google Sign-In', value: summary.googleUsers, color: '#DC2626', bg: '#FEF2F2' },
          { label: 'Password Enabled', value: summary.passwordUsers, color: '#1D4ED8', bg: '#EFF6FF' },
          { label: 'Staff & Agents', value: (summary.roleCounts?.STAFF || 0) + (summary.roleCounts?.SALARIED_AGENT || 0) + (summary.roleCounts?.FREELANCER_AGENT || 0), color: '#7C3AED', bg: '#F5F3FF' },
          { label: 'Partners & Doctors', value: (summary.roleCounts?.REFERRAL_PARTNER || 0) + (summary.roleCounts?.DOCTOR || 0) + (summary.roleCounts?.DIAGNOSTIC_LAB || 0) + (summary.roleCounts?.SCAN_CENTER || 0) + (summary.roleCounts?.PHARMACY || 0), color: '#059669', bg: '#ECFDF5' },
          { label: 'Patients', value: summary.roleCounts?.PATIENT || 0, color: '#0284C7', bg: '#F0F9FF' }
        ].map((card, idx) => (
          <div key={idx} style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '1rem 1.1rem',
            border: '1px solid #E2E8F0',
            boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
          }}>
            <div style={{ fontSize: '0.73rem', fontWeight: '700', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {card.label}
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: '900', color: card.color, marginTop: '0.25rem' }}>
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '14px',
        padding: '1rem 1.15rem',
        border: '1px solid #E2E8F0',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.75rem',
        alignItems: 'center'
      }}>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, phone, user ID, or role..."
            style={{
              width: '100%',
              padding: '0.62rem 0.9rem 0.62rem 2.3rem',
              borderRadius: '10px',
              border: '1px solid #CBD5E1',
              fontSize: '0.85rem',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        <select
          value={roleFilter}
          onChange={e => setRoleFilter(e.target.value)}
          style={{
            padding: '0.62rem 0.9rem',
            borderRadius: '10px',
            border: '1px solid #CBD5E1',
            fontSize: '0.84rem',
            fontWeight: '600',
            color: '#334155',
            backgroundColor: '#F8FAFC'
          }}
        >
          <option value="ALL">All Roles ({users.length})</option>
          {ROLE_OPTIONS.map(r => (
            <option key={r.value} value={r.value}>
              {r.label} ({summary.roleCounts?.[r.value] || 0})
            </option>
          ))}
        </select>

        <select
          value={providerFilter}
          onChange={e => setProviderFilter(e.target.value)}
          style={{
            padding: '0.62rem 0.9rem',
            borderRadius: '10px',
            border: '1px solid #CBD5E1',
            fontSize: '0.84rem',
            fontWeight: '600',
            color: '#334155',
            backgroundColor: '#F8FAFC'
          }}
        >
          <option value="ALL">All Signup Modes</option>
          <option value="google">Google Sign-In</option>
          <option value="apple">Apple Sign-In</option>
          <option value="password">Email / Password</option>
          <option value="admin_created">Admin Created</option>
          <option value="self_signup">Self Signup</option>
          <option value="partner_signup">Partner Inquiry</option>
        </select>
      </div>

      {/* Directory Table */}
      <div style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '16px',
        border: '1px solid #E2E8F0',
        overflow: 'hidden',
        boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
      }}>
        {error ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#DC2626', fontWeight: '700' }}>
            <AlertTriangle size={24} style={{ marginBottom: '0.5rem' }} />
            <div>{error}</div>
          </div>
        ) : loading ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B', fontWeight: '600' }}>
            Loading unified user directory...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
            <Users size={28} color="#94A3B8" style={{ marginBottom: '0.5rem' }} />
            <div style={{ fontWeight: '700', color: '#334155' }}>No matching users found</div>
            <div style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>Try clearing search or filter selections.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800' }}>User</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800' }}>Contact</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800' }}>Assigned Role</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800' }}>Auth Modes</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800' }}>Status</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const roleMeta = getRoleMeta(u.role);
                  const isSuspended = String(u.status || '').toUpperCase() === 'SUSPENDED';
                  return (
                    <tr key={`${u.id}_${u.email}_${u.phone}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                          {u.picture ? (
                            <img src={u.picture} alt="" style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #E2E8F0' }} />
                          ) : (
                            <div style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              backgroundColor: roleMeta.bg,
                              color: roleMeta.color,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: '900',
                              fontSize: '0.88rem',
                              flexShrink: 0
                            }}>
                              {(u.name || 'U').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div style={{ fontWeight: '800', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <span>{u.name}</span>
                              {u.hasDuplicateEntries && (
                                <span title="Duplicate entries detected across collections — click Merge Duplicates above" style={{ fontSize: '0.68rem', backgroundColor: '#FEF3C7', color: '#B45309', padding: '0.1rem 0.4rem', borderRadius: '6px', fontWeight: '800' }}>
                                  Duplicate ({u.recordCount})
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: '#64748B' }}>
                              ID: {u.id} {u.organization ? `• ${u.organization}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        {u.email && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#334155', fontWeight: '600' }}>
                            <Mail size={13} color="#64748B" />
                            <span>{u.email}</span>
                          </div>
                        )}
                        {u.phone && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748B', fontSize: '0.78rem', marginTop: '0.18rem' }}>
                            <Phone size={12} color="#94A3B8" />
                            <span>{u.phone}</span>
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '0.28rem 0.65rem',
                          borderRadius: '999px',
                          backgroundColor: roleMeta.bg,
                          color: roleMeta.color,
                          fontWeight: '800',
                          fontSize: '0.74rem'
                        }}>
                          {roleMeta.label}
                        </span>
                        {u.role === 'STAFF' && u.staffSubRole && (
                          <div style={{ fontSize: '0.71rem', color: '#64748B', marginTop: '0.2rem', fontWeight: '600' }}>
                            {u.staffSubRole.replace(/_/g, ' ')}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                          {(u.authProviders || []).map(p => {
                            const meta = PROVIDER_BADGES[p] || { label: p, bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' };
                            return (
                              <span key={p} style={{
                                fontSize: '0.7rem',
                                fontWeight: '700',
                                padding: '0.15rem 0.48rem',
                                borderRadius: '6px',
                                backgroundColor: meta.bg,
                                color: meta.color,
                                border: `1px solid ${meta.border}`
                              }}>
                                {meta.label}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          fontSize: '0.74rem',
                          fontWeight: '800',
                          padding: '0.22rem 0.55rem',
                          borderRadius: '8px',
                          backgroundColor: isSuspended ? '#FEE2E2' : '#ECFDF5',
                          color: isSuspended ? '#B91C1C' : '#047857'
                        }}>
                          {isSuspended ? <Ban size={12} /> : <CheckCircle2 size={12} />}
                          {u.status || 'Active'}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => openRoleModal(u)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.4rem 0.72rem',
                              borderRadius: '8px',
                              border: 'none',
                              backgroundColor: '#006B70',
                              color: '#FFFFFF',
                              fontWeight: '700',
                              fontSize: '0.76rem',
                              cursor: 'pointer'
                            }}
                          >
                            <UserCog size={13} />
                            Change Role
                          </button>

                          <button
                            onClick={() => {
                              setPasswordModalUser(u);
                              setNewPasswordInput('');
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.4rem 0.68rem',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              backgroundColor: '#FFFFFF',
                              color: '#334155',
                              fontWeight: '700',
                              fontSize: '0.76rem',
                              cursor: 'pointer'
                            }}
                          >
                            <KeyRound size={13} />
                            {u.hasPassword ? 'Reset Pass' : 'Set Pass'}
                          </button>

                          <button
                            onClick={() => handleToggleStatus(u)}
                            style={{
                              padding: '0.4rem 0.65rem',
                              borderRadius: '8px',
                              border: `1px solid ${isSuspended ? '#6EE7B7' : '#FECACA'}`,
                              backgroundColor: isSuspended ? '#ECFDF5' : '#FEF2F2',
                              color: isSuspended ? '#047857' : '#B91C1C',
                              fontWeight: '700',
                              fontSize: '0.76rem',
                              cursor: 'pointer'
                            }}
                          >
                            {isSuspended ? 'Activate' : 'Suspend'}
                          </button>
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

      {/* CHANGE ROLE MODAL */}
      {roleModalUser && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.55)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '18px',
            maxWidth: '480px',
            width: '100%',
            padding: '1.5rem',
            boxShadow: '0 20px 50px rgba(0,0,0,0.22)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900', color: '#0F172A' }}>Assign / Change User Role</h3>
              <button onClick={() => setRoleModalUser(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{
              backgroundColor: '#F8FAFC',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              border: '1px solid #E2E8F0',
              marginBottom: '1rem',
              fontSize: '0.83rem'
            }}>
              <div style={{ fontWeight: '800', color: '#0F172A' }}>{roleModalUser.name}</div>
              <div style={{ color: '#64748B', marginTop: '0.15rem' }}>
                {roleModalUser.email || 'No email'} {roleModalUser.phone ? `• ${roleModalUser.phone}` : ''}
              </div>
              <div style={{ color: '#006B70', fontWeight: '700', marginTop: '0.25rem' }}>
                Current Role: {getRoleMeta(roleModalUser.role).label}
              </div>
            </div>

            <form onSubmit={handleSaveRole} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>
                  New Role
                </label>
                <select
                  value={selectedNewRole}
                  onChange={e => setSelectedNewRole(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.88rem', fontWeight: '700' }}
                >
                  {ROLE_OPTIONS.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              {selectedNewRole === 'STAFF' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>
                    Staff Department / Sub-Role
                  </label>
                  <select
                    value={selectedStaffSubRole}
                    onChange={e => setSelectedStaffSubRole(e.target.value)}
                    style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.86rem', fontWeight: '600' }}
                  >
                    {STAFF_SUB_ROLES.map(sr => (
                      <option key={sr.value} value={sr.value}>{sr.label}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>
                  Organization / Branch (Optional)
                </label>
                <input
                  type="text"
                  value={organizationInput}
                  onChange={e => setOrganizationInput(e.target.value)}
                  placeholder="e.g., MedMarg Central Hub (Tirupati)"
                  style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.86rem', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ fontSize: '0.76rem', color: '#475569', backgroundColor: '#F0FDFA', padding: '0.65rem 0.8rem', borderRadius: '8px', border: '1px solid #CCFBF1' }}>
                This keeps the user's single unified account intact (Google, Apple & Email/Password all route to the new role immediately on next sign-in).
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() => setRoleModalUser(null)}
                  style={{ padding: '0.6rem 1rem', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', fontWeight: '700', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRole}
                  style={{ padding: '0.6rem 1.2rem', borderRadius: '10px', border: 'none', backgroundColor: '#006B70', color: '#FFFFFF', fontWeight: '800', cursor: 'pointer' }}
                >
                  {savingRole ? 'Saving...' : 'Save Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SET / RESET PASSWORD MODAL */}
      {passwordModalUser && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.55)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '18px',
            maxWidth: '440px',
            width: '100%',
            padding: '1.5rem',
            boxShadow: '0 20px 50px rgba(0,0,0,0.22)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: '900', color: '#0F172A' }}>
                {passwordModalUser.hasPassword ? 'Reset Account Password' : 'Set Password for OAuth Account'}
              </h3>
              <button onClick={() => setPasswordModalUser(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#475569', marginTop: 0 }}>
              Setting a password links Email/Password sign-in directly to <strong>{passwordModalUser.name}</strong> ({passwordModalUser.email || passwordModalUser.phone}) without creating a duplicate account.
            </p>

            <form onSubmit={handleSavePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>
                  New Password (min 6 characters)
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={newPasswordInput}
                  onChange={e => setNewPasswordInput(e.target.value)}
                  placeholder="Enter new password"
                  style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.88rem', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button
                  type="button"
                  onClick={() => setPasswordModalUser(null)}
                  style={{ padding: '0.6rem 1rem', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', fontWeight: '700', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  style={{ padding: '0.6rem 1.2rem', borderRadius: '10px', border: 'none', backgroundColor: '#006B70', color: '#FFFFFF', fontWeight: '800', cursor: 'pointer' }}
                >
                  {savingPassword ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
