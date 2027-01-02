import React, { useState } from 'react';
import {
  Upload,
  ExternalLink,
  CheckCircle2,
  FileText,
  X,
  Search,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { API_BASE } from '../../data/apiConfig';

export default function LabOrdersTab({ orders = [], onResultsUpdated = () => {}, currentUserName = 'Operations Desk', onRefresh }) {
  const [uploadModalOrder, setUploadModalOrder] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [labName, setLabName] = useState('MedMarg Partner Clinical Lab');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (text) => {
    setToastMsg(text);
    setTimeout(() => setToastMsg(null), 4500);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadModalOrder || !selectedFile) {
      alert('Please choose a PDF test report file (.pdf) to upload.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('reportPdf', selectedFile);
      formData.append('uploadedBy', currentUserName || 'Operations Desk');
      formData.append('labName', labName.trim() || 'MedMarg Partner Clinical Lab');
      formData.append('notes', notes.trim());

      const res = await fetch(`${API_BASE}/api/v1/reports/${encodeURIComponent(uploadModalOrder.id)}/upload-pdf`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`✅ PDF Report uploaded for Order #${uploadModalOrder.id}!`);
        onResultsUpdated(uploadModalOrder.id, data.report || { pdfUrl: data.pdfUrl, fileName: selectedFile.name });
        setUploadModalOrder(null);
        setSelectedFile(null);
        setNotes('');
      } else {
        alert(`⚠️ ${data?.error || 'Could not upload PDF report.'}`);
      }
    } catch (err) {
      alert('Network error while uploading PDF report.');
    } finally {
      setUploading(false);
    }
  };

  const filtered = orders.filter(o => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (o.id || '').toLowerCase().includes(q) ||
      (o.patient || o.patientName || '').toLowerCase().includes(q) ||
      (o.phone || '').toLowerCase().includes(q) ||
      (o.test || o.items || '').toLowerCase().includes(q);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {toastMsg && (
        <div style={{
          position: 'fixed', top: '24px', right: '24px', zIndex: 99999,
          backgroundColor: '#ECFDF5', border: '1.5px solid #34D399', color: '#065F46',
          padding: '0.85rem 1.4rem', borderRadius: '14px', fontWeight: '800', fontSize: '0.88rem',
          boxShadow: '0 10px 25px rgba(0,0,0,0.12)'
        }}>
          {toastMsg}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: '900', color: '#0F172A', margin: 0 }}>
            Test Reports Upload & Delivery Queue
          </h2>
          <p style={{ fontSize: '0.84rem', color: '#64748B', margin: '0.25rem 0 0' }}>
            Upload official laboratory PDF test reports for received orders. Uploaded reports are automatically delivered to eligible patients and referral partners.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: '800', backgroundColor: '#E0F2FE', color: '#0369A1', padding: '0.4rem 0.8rem', borderRadius: '10px' }}>
            {orders.length} Orders
          </span>
          {onRefresh && (
            <button onClick={onRefresh} style={{ padding: '0.5rem 0.85rem', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', fontSize: '0.8rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <RefreshCw size={14} /> Refresh
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div style={{ position: 'relative' }}>
        <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search order ID, patient name, phone, or tests..."
          style={{ width: '100%', padding: '0.7rem 1rem 0.7rem 2.5rem', borderRadius: '12px', border: '1px solid #CBD5E1', fontSize: '0.86rem', boxSizing: 'border-box', backgroundColor: '#FFFFFF' }}
        />
      </div>

      {/* Orders List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {filtered.length === 0 ? (
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '2.5rem', textAlign: 'center', border: '1px solid #E2E8F0', color: '#64748B' }}>
            No matching orders found.
          </div>
        ) : (
          filtered.map(ord => {
            const hasUploadedPdf = Boolean(ord.reportPdfUrl || ord.uploadedReportFileName);
            const downloadHref = `${API_BASE}/api/v1/reports/${encodeURIComponent(ord.id)}/download?admin=1`;
            return (
              <div key={ord.id} style={{
                backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '1.15rem 1.35rem',
                border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', flexWrap: 'wrap', gap: '1rem',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: '900', color: '#006B70', fontSize: '0.86rem' }}>{ord.id}</span>
                    {ord.barcode && (
                      <span style={{ fontSize: '0.7rem', backgroundColor: '#F1F5F9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: '700' }}>
                        Barcode: {ord.barcode}
                      </span>
                    )}
                    <span style={{
                      fontSize: '0.7rem', fontWeight: '800', padding: '0.15rem 0.5rem', borderRadius: '6px',
                      backgroundColor: hasUploadedPdf || ord.status === 'REPORT_READY' ? '#ECFDF5' : '#FEF3C7',
                      color: hasUploadedPdf || ord.status === 'REPORT_READY' ? '#047857' : '#B45309'
                    }}>
                      {hasUploadedPdf ? 'PDF REPORT UPLOADED' : (ord.status || 'PROCESSING')}
                    </span>
                  </div>
                  <div style={{ fontWeight: '900', fontSize: '1.05rem', color: '#0F172A', marginTop: '0.3rem' }}>
                    {ord.patient || ord.patientName}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#047857', fontWeight: '700', marginTop: '0.15rem' }}>
                    {ord.test || ord.items}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.2rem' }}>
                    Collector: {ord.collector || ord.assignedAgent || 'Assigned'} • Slot: {ord.slot || 'Today'}
                    {ord.uploadedReportFileName ? ` • File: ${ord.uploadedReportFileName}` : ''}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      setUploadModalOrder(ord);
                      setSelectedFile(null);
                      setNotes('');
                    }}
                    style={{
                      padding: '0.6rem 1.05rem', borderRadius: '10px', border: 'none',
                      backgroundColor: '#006B70', color: '#FFFFFF', fontWeight: '800', fontSize: '0.82rem',
                      cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem'
                    }}
                  >
                    <Upload size={15} /> {hasUploadedPdf ? 'Replace PDF Report' : 'Upload PDF Report'}
                  </button>

                  {hasUploadedPdf && (
                    <a
                      href={downloadHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: '0.6rem 1rem', borderRadius: '10px', border: '1px solid #059669',
                        backgroundColor: '#ECFDF5', color: '#047857', fontWeight: '800', fontSize: '0.82rem',
                        textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                      }}
                    >
                      <FileText size={15} /> View PDF <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* UPLOAD PDF REPORT MODAL */}
      {uploadModalOrder && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', maxWidth: '480px', width: '100%', padding: '1.5rem', boxShadow: '0 20px 50px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900' }}>Upload PDF Test Report</h3>
                <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.15rem' }}>
                  {uploadModalOrder.id} • {uploadModalOrder.patient || uploadModalOrder.patientName}
                </div>
              </div>
              <button onClick={() => setUploadModalOrder(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ padding: '1rem', borderRadius: '12px', border: '2px dashed #006B70', backgroundColor: '#F0FDFA', textAlign: 'center' }}>
                <Upload size={26} color="#006B70" style={{ marginBottom: '0.4rem' }} />
                <div style={{ fontWeight: '800', fontSize: '0.84rem', color: '#0F172A', marginBottom: '0.4rem' }}>
                  {selectedFile ? selectedFile.name : 'Choose Partner Laboratory PDF File (.pdf)'}
                </div>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  required
                  onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                  style={{ fontSize: '0.8rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Processing Lab Name</label>
                <input
                  value={labName}
                  onChange={e => setLabName(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '800', marginBottom: '0.3rem' }}>Optional Notes</label>
                <input
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="e.g., Partner lab verified final PDF"
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ fontSize: '0.75rem', color: '#0F766E', backgroundColor: '#F0FDFA', padding: '0.65rem 0.8rem', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldCheck size={15} />
                Marks order <strong>REPORT_READY</strong>, unlocks any Referral Partner commission, and respects patient access privacy rules automatically.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" onClick={() => setUploadModalOrder(null)} style={{ padding: '0.6rem 1rem', borderRadius: '9px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontWeight: '700', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={uploading || !selectedFile} style={{ padding: '0.6rem 1.2rem', borderRadius: '9px', border: 'none', backgroundColor: '#006B70', color: '#FFF', fontWeight: '800', cursor: 'pointer' }}>
                  {uploading ? 'Uploading PDF...' : 'Upload & Publish Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
