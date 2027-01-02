import React, { useState } from 'react';
import { Briefcase, UserPlus, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function FrontOfficeFreelancerRegisterTab({ API_BASE, safeFetch }) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    city: 'Tirupati',
    qualification: 'DMLT (Diploma Medical Lab Tech)',
    paramedicalCert: '',
    experience: '2 Years',
    assignedZone: 'All Zones (Open Broadcast)'
  });
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');

    if (!form.name.trim() || !form.phone.trim()) {
      setErrorMsg('Freelancer Full Name and 10-digit Mobile Number are required.');
      return;
    }

    setSubmitting(true);
    try {
      const fetcher = safeFetch || fetch;
      const res = await fetcher(`${API_BASE}/api/v1/admin/freelancers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          password: form.password.trim() || 'Medmarg@123',
          city: form.city.trim() || 'Tirupati',
          qualification: form.qualification.trim(),
          paramedicalCert: form.paramedicalCert.trim(),
          experience: form.experience.trim(),
          assignedZone: form.assignedZone
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(`✅ New Freelancer "${data.freelancer?.name || form.name}" registered (ID: ${data.freelancer?.id}) and sent to Admin KYC Verification Queue.`);
        setForm({
          name: '', phone: '', email: '', password: '', city: 'Tirupati',
          qualification: 'DMLT (Diploma Medical Lab Tech)', paramedicalCert: '',
          experience: '2 Years', assignedZone: 'All Zones (Open Broadcast)'
        });
      } else {
        setErrorMsg(data?.error || 'Could not register freelancer. This email or phone may already exist.');
      }
    } catch (err) {
      setErrorMsg('Network error while registering freelancer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', border: '1px solid #E2E8F0', padding: '1.5rem 1.75rem', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
          <Briefcase size={20} color="#006B70" />
          <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: '900', color: '#0F172A' }}>
            Register New Freelance Phlebotomist
          </h2>
        </div>
        <p style={{ margin: '0 0 1.25rem', fontSize: '0.84rem', color: '#64748B' }}>
          Front Office intake form to register a new freelance phlebotomist. Final KYC approval, commission rates, and wallet payouts are managed exclusively by Super Admin.
        </p>

        {successMsg && (
          <div style={{ marginBottom: '1rem', padding: '0.85rem 1rem', borderRadius: '10px', backgroundColor: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46', fontWeight: '700', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={18} /> <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div style={{ marginBottom: '1rem', padding: '0.85rem 1rem', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontWeight: '700', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldAlert size={18} /> <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Full Name *</label>
              <input required placeholder="e.g., Suresh Kumar" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>10-Digit Mobile Number *</label>
              <input required placeholder="e.g., 9876543210" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Email Address</label>
              <input type="email" placeholder="phlebo@gmail.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Initial Password (Optional)</label>
              <input placeholder="Default: Medmarg@123" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Qualification</label>
              <input value={form.qualification} onChange={e => setForm({ ...form, qualification: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Paramedical Reg / Cert No.</label>
              <input placeholder="e.g., AP-PMC-48210" value={form.paramedicalCert} onChange={e => setForm({ ...form, paramedicalCert: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>City</label>
              <input value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Experience</label>
              <input value={form.experience} onChange={e => setForm({ ...form, experience: e.target.value })} style={{ width: '100%', padding: '0.65rem', borderRadius: '9px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{
              marginTop: '0.4rem', padding: '0.82rem 1.25rem', borderRadius: '11px', border: 'none',
              backgroundColor: '#006B70', color: '#FFFFFF', fontWeight: '900', fontSize: '0.9rem',
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem'
            }}
          >
            <UserPlus size={17} />
            {submitting ? 'Registering Freelancer...' : 'Register New Freelancer'}
          </button>
        </form>
      </div>
    </div>
  );
}
