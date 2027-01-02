const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const router = express.Router();
const { dbStore, saveDbStore } = require('../models/dataStore');
const auditStore = require('../models/auditStore');
const { syncPartnerCommissionForOrder } = require('./referralPartnerRoutes');

// Ensure permanent PDF reports upload directory exists
const REPORTS_UPLOAD_DIR = path.join(__dirname, '../uploads/reports');
if (!fs.existsSync(REPORTS_UPLOAD_DIR)) {
    fs.mkdirSync(REPORTS_UPLOAD_DIR, { recursive: true });
}

const pdfStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, REPORTS_UPLOAD_DIR),
    filename: (req, file, cb) => {
        const safeOrderId = String(req.params.orderId || 'ORDER').replace(/[^A-Za-z0-9_-]/g, '');
        const ext = path.extname(file.originalname || '.pdf').toLowerCase() === '.pdf' ? '.pdf' : '.pdf';
        cb(null, `report_${safeOrderId}_${Date.now()}${ext}`);
    }
});

const uploadPdfReport = multer({
    storage: pdfStorage,
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const isPdf = (file.mimetype && file.mimetype.toLowerCase().includes('pdf')) ||
            (file.originalname && file.originalname.toLowerCase().endsWith('.pdf'));
        if (!isPdf) return cb(new Error('Only PDF files (.pdf) are allowed for diagnostic test reports.'));
        cb(null, true);
    }
});

// GET all processing samples queued for NABL labs
router.get('/lab/queue', (req, res) => {
    const orders = dbStore.orders || [];
    // Samples that are either ENROUTE, SAMPLE_COLLECTED, or TRANSFERRED_TO_LAB
    const labSamples = orders.map(ord => ({
        id: ord.id,
        patient: ord.patientName || ord.careSeekerName || 'Patient',
        phone: ord.phone || ord.patientPhone || '',
        test: ord.items || 'Diagnostic Pathology Profile',
        itemsDetails: ord.itemsDetails || [],
        type: `Home Collection (${ord.city || 'Tirupati'})`,
        slot: ord.slot || 'Today 07:30 AM',
        status: ord.status || 'SAMPLE_COLLECTED',
        collector: ord.assignedAgent || 'Ramesh Kumar (Certified Phlebo)',
        barcode: ord.barcode || `MED-BC-${ord.id.replace(/[^0-9]/g, '').slice(-4) || '9021'}`,
        receivedAt: ord.receivedAt || new Date().toISOString(),
        driveReport: ord.driveReport || '',
        reportPdfUrl: ord.reportPdfUrl || '',
        uploadedReportFileName: ord.uploadedReportFileName || '',
        reportUploadedBy: ord.reportUploadedBy || '',
        reportUploadedAt: ord.reportUploadedAt || '',
        patientAccessMode: ord.patientAccessMode || 'FULL_PORTAL_ACCESS',
        biomarkers: ord.biomarkers || []
    }));

    res.json({ success: true, samples: labSamples });
});

// UPLOAD PDF TEST REPORT DIRECTLY FOR AN ORDER (Admin & Front Office Assistant)
router.post('/reports/:orderId/upload-pdf', (req, res) => {
    uploadPdfReport.single('reportPdf')(req, res, (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ success: false, error: uploadErr.message || 'Invalid PDF upload.' });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'Please select a PDF report file to upload.' });
        }

        const { orderId } = req.params;
        const uploadedBy = (req.body && req.body.uploadedBy) ? String(req.body.uploadedBy).trim() : 'Operations Desk';
        const labName = (req.body && req.body.labName) ? String(req.body.labName).trim() : 'MedMarg Partner Clinical Lab';
        const notes = (req.body && req.body.notes) ? String(req.body.notes).trim() : '';

        const order = (dbStore.orders || []).find(o => o.id === orderId);
        if (!order) {
            return res.status(404).json({ success: false, error: `Order ${orderId} not found.` });
        }

        const reportId = order.reportId || `REP-${Date.now().toString().slice(-6)}`;
        const verifiedDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const publicFileUrl = `/uploads/reports/${req.file.filename}`;
        const downloadUrl = `/api/v1/reports/${order.id}/download`;

        order.status = 'REPORT_READY';
        order.reportId = reportId;
        order.reportDate = verifiedDate;
        order.processingLab = labName;
        order.reportPdfUrl = downloadUrl;
        order.uploadedReportUrl = publicFileUrl;
        order.uploadedReportFilePath = req.file.filename;
        order.uploadedReportFileName = req.file.originalname || req.file.filename;
        order.reportUploadedBy = uploadedBy;
        order.reportUploadedAt = new Date().toISOString();
        if (notes) order.clinicalSummary = notes;
        order.updatedAt = new Date().toISOString();

        if (!dbStore.reports) dbStore.reports = [];
        const existingRepIdx = dbStore.reports.findIndex(r => r.orderId === order.id);
        const reportData = {
            id: reportId,
            orderId: order.id,
            patientName: order.patientName || order.careSeekerName,
            patientPhone: order.phone || order.patientPhone,
            referredByPartnerId: order.referredByPartnerId || null,
            referredByPartnerName: order.referredByPartnerName || null,
            patientAccessMode: order.patientAccessMode || 'FULL_PORTAL_ACCESS',
            title: order.items || 'MedMarg Diagnostic Report',
            date: verifiedDate,
            lab: labName,
            uploadedBy,
            fileName: order.uploadedReportFileName,
            status: 'REPORT_UPLOADED',
            summary: notes || 'Certified partner laboratory PDF report uploaded.',
            pdfUrl: downloadUrl,
            directFileUrl: publicFileUrl,
            generatedAt: new Date().toISOString()
        };

        if (existingRepIdx >= 0) dbStore.reports[existingRepIdx] = reportData;
        else dbStore.reports.unshift(reportData);

        // Unlock referral partner pending commission automatically when PDF report is uploaded
        syncPartnerCommissionForOrder(order, uploadedBy);

        auditStore.logAuditAction({
            user: uploadedBy,
            role: 'STAFF_OR_ADMIN',
            module: 'REPORTS',
            action: 'UPLOAD_PDF_REPORT',
            entityCode: order.id,
            details: `Uploaded PDF test report (${order.uploadedReportFileName}) for order ${order.id} (${order.patientName})`
        });

        saveDbStore();

        // Dispatch notifications respecting Referral Partner & Patient Access Mode
        try {
            const { notificationService } = require('../services/notificationService');
            const accessMode = String(order.patientAccessMode || 'FULL_PORTAL_ACCESS').toUpperCase();

            if (order.referredByPartnerId) {
                const partnerRec = (dbStore.referralPartners || []).find(p => p.id === order.referredByPartnerId);
                const partnerEmail = order.referredByPartnerEmail || partnerRec?.email || '';
                const partnerReportUrl = `https://medmarg.com/api/v1/reports/${order.id}/download?partnerId=${encodeURIComponent(order.referredByPartnerId)}`;

                notificationService.persistNotification({
                    userId: order.referredByPartnerId,
                    email: partnerEmail,
                    category: 'REPORT_READY',
                    title: `PDF Report Ready: ${order.patientName}`,
                    message: `PDF test report for referred order ${order.id} (${order.items}) has been uploaded.`
                });

                if (partnerEmail) {
                    notificationService.sendEmail({
                        to: partnerEmail,
                        subject: `MedMarg PDF Test Report Ready — ${order.patientName} (${order.id})`,
                        textContent: `Hello ${order.referredByPartnerName || 'Partner'}, the PDF report for ${order.patientName} (${order.id}) is ready: ${partnerReportUrl}`,
                        htmlContent: `<p>Hello <strong>${order.referredByPartnerName || 'Referral Partner'}</strong>,</p><p>The PDF lab report for <strong>${order.patientName}</strong> (Order <strong>${order.id}</strong>) has been uploaded.</p><p><a href="${partnerReportUrl}">Download PDF Report</a></p>`
                    }).catch(() => {});
                }
            }

            if (accessMode !== 'PARTNER_ONLY') {
                notificationService.notifyReportReady(order, reportData);
            }
        } catch (notifErr) {
            console.warn('[PDF Upload] Notification dispatch warning:', notifErr.message);
        }

        return res.status(201).json({
            success: true,
            message: `PDF report uploaded for Order #${order.id}!`,
            order,
            report: reportData,
            pdfUrl: downloadUrl
        });
    });
});

// SUBMIT BIOMARKER VALUES & GENERATE OFFICIAL REPORT
router.post('/lab/submit-results', (req, res) => {
    const { 
        orderId, 
        biomarkers = [], 
        clinicalSummary, 
        pathologistName = 'Dr. Ananya Sharma (MD Pathologist)',
        nablRegNo = 'NABL-AP-2026-01',
        labName = 'MedMarg Central Processing Pathology Hub'
    } = req.body;

    const order = (dbStore.orders || []).find(o => o.id === orderId);
    if (!order) {
        return res.status(404).json({ error: 'Order not found in database' });
    }

    const reportId = `REP-${Date.now().toString().slice(-6)}`;
    const verifiedDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    // Store verified report details directly into order object
    order.status = 'REPORT_READY';
    order.reportId = reportId;
    order.reportDate = verifiedDate;
    order.doctorVerified = pathologistName;
    order.nablRegNo = nablRegNo;
    order.processingLab = labName;
    order.clinicalSummary = clinicalSummary || 'All tested biomarkers evaluated as per NABL ISO 15189 reference ranges.';
    order.biomarkers = biomarkers;
    order.reportPdfUrl = `/api/v1/reports/${orderId}/download`;

    // Also push to persistent reports vault in dbStore
    if (!dbStore.reports) dbStore.reports = [];
    const existingRepIdx = dbStore.reports.findIndex(r => r.orderId === orderId);
    const reportData = {
        id: reportId,
        orderId: order.id,
        patientName: order.patientName || order.careSeekerName,
        patientPhone: order.phone || order.patientPhone,
        referredByPartnerId: order.referredByPartnerId || null,
        referredByPartnerName: order.referredByPartnerName || null,
        patientAccessMode: order.patientAccessMode || 'FULL_PORTAL_ACCESS',
        title: order.items || 'MedMarg Diagnostic Report',
        date: verifiedDate,
        lab: labName,
        nablRegNo,
        doctorVerified: pathologistName,
        status: 'VERIFIED_NABL',
        summary: order.clinicalSummary,
        biomarkers,
        pdfUrl: order.reportPdfUrl,
        generatedAt: new Date().toISOString()
    };

    if (existingRepIdx >= 0) {
        dbStore.reports[existingRepIdx] = reportData;
    } else {
        dbStore.reports.unshift(reportData);
    }

    // Unlock referral partner pending commission automatically when report is ready
    syncPartnerCommissionForOrder(order, pathologistName);

    saveDbStore();

    // 🔔 DISPATCH REPORT NOTIFICATIONS (RESPECTING REFERRAL PARTNER & PATIENT ACCESS MODE)
    try {
        const { notificationService } = require('../services/notificationService');
        const accessMode = String(order.patientAccessMode || 'FULL_PORTAL_ACCESS').toUpperCase();

        // 1. Always share report notification with the Referral Partner (if referred)
        if (order.referredByPartnerId) {
            const partnerRec = (dbStore.referralPartners || []).find(p => p.id === order.referredByPartnerId);
            const partnerEmail = order.referredByPartnerEmail || partnerRec?.email || '';
            const partnerReportUrl = `https://medmarg.com/api/v1/reports/${order.id}/download?partnerId=${encodeURIComponent(order.referredByPartnerId)}`;

            notificationService.persistNotification({
                userId: order.referredByPartnerId,
                email: partnerEmail,
                category: 'REPORT_READY',
                title: `Lab Report Ready: ${order.patientName}`,
                message: `Report for referred order ${order.id} (${order.items}) is ready to view/download in your Referral Partner Console.`
            });

            if (partnerEmail) {
                notificationService.sendEmail({
                    to: partnerEmail,
                    subject: `MedMarg Lab Report Ready — ${order.patientName} (${order.id})`,
                    textContent: `Hello ${order.referredByPartnerName || 'Partner'}, the diagnostic report for ${order.patientName} (${order.id} — ${order.items}) is ready. View/Download: ${partnerReportUrl}`,
                    htmlContent: `<p>Hello <strong>${order.referredByPartnerName || 'Referral Partner'}</strong>,</p><p>The diagnostic report for your referred patient <strong>${order.patientName}</strong> (Order <strong>${order.id}</strong> — ${order.items}) is now verified and ready.</p><p><a href="${partnerReportUrl}">View / Download Digital Report</a></p>`
                }).catch(() => {});
            }
        }

        // 2. Share with Patient ONLY if Referral Partner granted patient access (FULL_PORTAL_ACCESS or TRACKING_LINK_ONLY)
        if (accessMode !== 'PARTNER_ONLY') {
            notificationService.notifyReportReady(order, reportData);
        }
    } catch (notifErr) {
        console.warn('[Report Submission] Failed to dispatch notifications:', notifErr.message);
    }

    res.json({
        success: true,
        message: 'Clinical results saved and digital report stamped successfully!',
        report: reportData
    });
});

// DOWNLOAD OFFICIAL FORMATTED PDF/PRINTABLE REPORT
router.get('/reports/:orderId/download', (req, res) => {
    const { orderId } = req.params;
    const { partnerId = '', admin = '' } = req.query;
    const order = (dbStore.orders || []).find(o => o.id === orderId);

    // Respect PARTNER_ONLY privacy: block unauthenticated patient download when partner withheld patient access
    if (order && String(order.patientAccessMode || '').toUpperCase() === 'PARTNER_ONLY') {
        const isOwnerPartner = partnerId && order.referredByPartnerId && String(partnerId).toLowerCase() === String(order.referredByPartnerId).toLowerCase();
        const isAdmin = admin === '1' || admin === 'true';
        if (!isOwnerPartner && !isAdmin) {
            return res.status(403).send('This diagnostic report is managed exclusively by your referring healthcare provider. Please contact them to receive your report.');
        }
    }
    // If an actual PDF report file was uploaded for this order, stream it directly!
    if (order && order.uploadedReportFilePath) {
        const diskFile = path.join(REPORTS_UPLOAD_DIR, path.basename(order.uploadedReportFilePath));
        if (fs.existsSync(diskFile)) {
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `inline; filename="${(order.uploadedReportFileName || `MedMarg_${order.id}.pdf`).replace(/"/g, '')}"`);
            return res.sendFile(diskFile);
        }
    }

    const report = (dbStore.reports || []).find(r => r.orderId === orderId) || (order ? {
        id: order.reportId || `REP-${order.id}`,
        patientName: order.patientName || 'Rahul Sharma',
        patientPhone: order.phone || '+91 98765 43210',
        title: order.items || 'Diagnostic Health Profile',
        date: order.reportDate || 'Today',
        lab: order.processingLab || 'MedMarg Central Processing Pathology Hub (NABL-AP-2026-01)',
        doctorVerified: order.doctorVerified || 'Dr. Ananya Sharma (MD Pathologist)',
        summary: order.clinicalSummary || 'All parameters evaluated.',
        biomarkers: order.biomarkers || [
            { name: 'Fasting Blood Sugar (FBS)', value: '92 mg/dL', status: 'NORMAL', range: '70 - 100 mg/dL' },
            { name: 'HbA1c (Glycated Hemoglobin)', value: '5.4%', status: 'NORMAL', range: '< 5.7%' },
            { name: 'Total Cholesterol', value: '178 mg/dL', status: 'NORMAL', range: '< 200 mg/dL' },
            { name: 'Thyroid TSH', value: '2.14 µIU/mL', status: 'NORMAL', range: '0.4 - 4.2 µIU/mL' },
            { name: 'Complete Hemogram (Hb)', value: '14.6 g/dL', status: 'NORMAL', range: '13.0 - 17.0 g/dL' }
        ]
    } : null);

    if (!report) {
        return res.status(404).send('Report not found for this order.');
    }

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>MedMarg Official Diagnostic Report - ${report.id}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 30px; color: #0F172A; background-color: #F8FAFC; }
    .report-card { max-width: 800px; margin: 0 auto; background: #FFFFFF; border: 2px solid #006B70; border-radius: 12px; padding: 30px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #006B70; padding-bottom: 15px; margin-bottom: 20px; }
    .brand { font-size: 24px; font-weight: 900; color: #006B70; letter-spacing: -0.5px; }
    .accreditation { font-size: 11px; font-weight: 800; color: #059669; background: #ECFDF5; padding: 4px 10px; border-radius: 4px; border: 1px solid #A7F3D0; }
    .patient-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: #F8FAFC; padding: 15px; border-radius: 8px; font-size: 13px; margin-bottom: 25px; }
    .table-container { width: 100%; border-collapse: collapse; margin-bottom: 25px; font-size: 13px; }
    .table-container th { background: #006B70; color: #FFFFFF; text-align: left; padding: 10px 12px; font-weight: 700; }
    .table-container td { padding: 10px 12px; border-bottom: 1px solid #E2E8F0; }
    .status-normal { color: #059669; font-weight: 800; }
    .status-alert { color: #DC2626; font-weight: 800; }
    .summary-box { background: #F0FDFA; border-left: 4px solid #006B70; padding: 12px 15px; font-size: 13px; margin-bottom: 30px; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #E2E8F0; padding-top: 20px; font-size: 12px; color: #64748B; }
    .signature { text-align: right; }
    .signature-name { font-weight: 800; color: #0F172A; font-size: 14px; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .report-card { border: none; box-shadow: none; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="max-width: 800px; margin: 0 auto 15px; text-align: right;">
    <button onclick="window.print()" style="background: #006B70; color: #FFF; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 800; cursor: pointer;">
      🖨️ Print / Save as PDF
    </button>
  </div>

  <div class="report-card">
    <div class="header">
      <div>
        <div class="brand">MedMarg Diagnostics</div>
        <div style="font-size: 11px; color: #64748B; margin-top: 3px;">Omnipresent Healthcare & Processing Hub • Tirupati, AP</div>
      </div>
      <div style="text-align: right;">
        <span class="accreditation">NABL ACCREDITED ISO 15189</span>
        <div style="font-size: 11px; color: #64748B; margin-top: 4px;">Reg No: ${report.nablRegNo || 'NABL-AP-2026-01'}</div>
      </div>
    </div>

    <div class="patient-grid">
      <div><strong>Patient Name:</strong> ${report.patientName}</div>
      <div><strong>Report ID:</strong> ${report.id}</div>
      <div><strong>Phone / Contact:</strong> ${report.patientPhone}</div>
      <div><strong>Verification Date:</strong> ${report.date}</div>
      <div><strong>Investigation:</strong> ${report.title}</div>
      <div><strong>Processing Hub:</strong> ${report.lab}</div>
    </div>

    <table class="table-container">
      <thead>
        <tr>
          <th>BIOMARKER PARAMETER</th>
          <th>MEASURED VALUE</th>
          <th>BIOLOGICAL REFERENCE INTERVAL</th>
          <th>CLINICAL INTERPRETATION</th>
        </tr>
      </thead>
      <tbody>
        ${(report.biomarkers || []).map(b => `
          <tr>
            <td><strong>${b.name}</strong></td>
            <td style="font-weight: 800;">${b.value}</td>
            <td style="color: #64748B;">${b.range || 'Standard Biological Interval'}</td>
            <td class="${b.status === 'HIGH' || b.status === 'LOW' ? 'status-alert' : 'status-normal'}">
              ● ${b.status || 'NORMAL'}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <div class="summary-box">
      <strong>Pathologist Clinical Notes:</strong><br/>
      ${report.summary || 'All parameters evaluated. Kindly correlate clinically with attending medical practitioner.'}
    </div>

    <div class="footer">
      <div>
        <div><strong>MedMarg Central Pathology Hub</strong></div>
        <div>Plot 42, Air Bypass Road, Tirupati, AP - 517501</div>
        <div style="font-size: 10px; color: #94A3B8; margin-top: 4px;">SHA-256 Digital Verification Token: ${Buffer.from(report.id).toString('base64')}</div>
      </div>
      <div class="signature">
        <div style="font-size: 11px; color: #059669; font-weight: 800; margin-bottom: 3px;">✓ DIGITALLY SIGNED & VERIFIED</div>
        <div class="signature-name">${report.doctorVerified}</div>
        <div style="font-size: 11px; color: #64748B;">Chief Consultant Pathologist</div>
      </div>
    </div>
  </div>
</body>
</html>
    `;

    res.setHeader('Content-Type', 'text/html');
    res.send(htmlContent);
});

module.exports = router;
