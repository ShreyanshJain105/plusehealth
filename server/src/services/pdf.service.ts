import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import type { AuthenticatedActor, PrescriptionDTO } from '../types/contracts.js';
import { recordAuditLog } from './audit.service.js';
import { getPrescriptionForActor } from './ehr.service.js';

function drawPrescriptionPdf(doc: PDFKit.PDFDocument, rx: PrescriptionDTO): void {
  const teal = '#0F766E';
  const darkSlate = '#0C1726';
  const mutedSlate = '#475569';
  const lineBorder = '#CBD5E1';
  const softFill = '#F0FDFA';

  const pageWidth = doc.page.width - 96; // 48pt margins left + right
  const left = 48;

  // Header Banner
  doc.rect(0, 0, doc.page.width, 94).fill(teal);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text('PULSEHEALTH CARE PLATFORM', left, 24);
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#CCFBF1')
    .text('ELECTRONIC CLINICAL PRESCRIPTION  |  HIPAA-VERIFIED DIGITAL RX', left, 50);

  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#FFFFFF')
    .text(rx.prescriptionNumber, left, 28, { width: pageWidth, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#CCFBF1')
    .text(`Issued: ${new Date(rx.issuedAt).toUTCString()}`, left, 46, {
      width: pageWidth,
      align: 'right',
    });

  let y = 114;

  // Two-column Provider & Patient Metadata Box
  doc.roundedRect(left, y, pageWidth, 96, 6).fillAndStroke('#F8FAFC', lineBorder);

  const colWidth = pageWidth / 2 - 16;
  doc
    .fillColor(teal)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text('PRESCRIBING PHYSICIAN', left + 14, y + 12);
  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(rx.doctor?.fullName || 'Attending Physician', left + 14, y + 26, { width: colWidth });
  doc
    .fillColor(mutedSlate)
    .font('Helvetica')
    .fontSize(9)
    .text(
      `${rx.doctor?.specialty || 'General Medicine'}  •  ${(rx.doctor?.qualifications || []).join(', ')}`,
      left + 14,
      y + 42,
      { width: colWidth }
    )
    .text(`License #: ${rx.doctor?.licenseNumber || 'N/A'}`, left + 14, y + 56, { width: colWidth })
    .text(rx.doctor?.clinicAddress || 'PulseHealth Virtual Clinic', left + 14, y + 70, {
      width: colWidth,
    });

  const rightColX = left + pageWidth / 2 + 8;
  doc
    .fillColor(teal)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text('PATIENT DETAILS', rightColX, y + 12);
  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(rx.patient?.fullName || 'Patient', rightColX, y + 26, { width: colWidth });
  doc
    .fillColor(mutedSlate)
    .font('Helvetica')
    .fontSize(9)
    .text(
      `DOB: ${rx.patient?.dateOfBirth || 'On File'}  •  Blood Group: ${rx.patient?.bloodGroup || 'Unknown'}`,
      rightColX,
      y + 42,
      { width: colWidth }
    )
    .text(`Email: ${rx.patient?.email || 'N/A'}`, rightColX, y + 56, { width: colWidth })
    .text(`Allergy Review: ${rx.allergyAcknowledged ? 'Acknowledged & Cleared' : 'Pending'}`, rightColX, y + 70, {
      width: colWidth,
    });

  y += 114;

  // Diagnosis & Vitals Strip
  doc.roundedRect(left, y, pageWidth, 64, 6).fillAndStroke(softFill, '#99F6E4');
  doc
    .fillColor(teal)
    .font('Helvetica-Bold')
    .fontSize(9)
    .text('PRIMARY CLINICAL DIAGNOSIS', left + 14, y + 10);
  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .text(
      `${rx.diagnosis}${rx.icd10Code ? `  [ICD-10: ${rx.icd10Code}]` : ''}`,
      left + 14,
      y + 24,
      { width: pageWidth - 28 }
    );

  const vitalsParts: string[] = [];
  if (rx.vitals?.bloodPressure) vitalsParts.push(`BP: ${rx.vitals.bloodPressure}`);
  if (rx.vitals?.heartRateBpm) vitalsParts.push(`HR: ${rx.vitals.heartRateBpm} bpm`);
  if (rx.vitals?.temperatureC) vitalsParts.push(`Temp: ${rx.vitals.temperatureC} °C`);
  if (rx.vitals?.spo2Percent) vitalsParts.push(`SpO2: ${rx.vitals.spo2Percent}%`);
  if (rx.vitals?.weightKg) vitalsParts.push(`Weight: ${rx.vitals.weightKg} kg`);

  doc
    .fillColor(mutedSlate)
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      vitalsParts.length > 0 ? `Vitals: ${vitalsParts.join('   |   ')}` : 'Vitals: Standard clinical intake',
      left + 14,
      y + 44,
      { width: pageWidth - 28 }
    );

  y += 82;

  // Rx Section Header
  doc.fillColor(teal).font('Helvetica-Bold').fontSize(14).text('Rx', left, y);
  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('PRESCRIBED MEDICATION & DOSAGE SCHEDULE', left + 26, y + 3);
  y += 24;

  // Table Header
  doc.rect(left, y, pageWidth, 22).fill(darkSlate);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
  doc.text('MEDICATION & STRENGTH', left + 8, y + 7, { width: 170 });
  doc.text('FREQ / TIMING', left + 184, y + 7, { width: 120 });
  doc.text('DURATION', left + 310, y + 7, { width: 58 });
  doc.text('QTY', left + 372, y + 7, { width: 38 });
  doc.text('INSTRUCTIONS', left + 414, y + 7, { width: pageWidth - 420 });
  y += 22;

  // Medication Rows
  rx.medications.forEach((med, idx) => {
    const rowHeight = 38;
    if (y + rowHeight > doc.page.height - 130) {
      doc.addPage();
      y = 48;
    }

    doc
      .rect(left, y, pageWidth, rowHeight)
      .fillAndStroke(idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC', lineBorder);

    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`${med.drugName} (${med.strength})`, left + 8, y + 6, { width: 170 });
    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(7.5)
      .text(`${med.form.toUpperCase()} • ${med.route}`, left + 8, y + 20, { width: 170 });

    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`${med.frequency} (${med.dosesPerDay}/day)`, left + 184, y + 6, { width: 120 });
    doc
      .fillColor(teal)
      .font('Helvetica')
      .fontSize(7.5)
      .text(med.doseTimes.join(', '), left + 184, y + 20, { width: 120 });

    doc
      .fillColor(darkSlate)
      .font('Helvetica')
      .fontSize(8.5)
      .text(`${med.durationDays} days`, left + 310, y + 12, { width: 58 });

    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`${med.totalQuantity}`, left + 372, y + 12, { width: 38 });

    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(8)
      .text(med.instructions, left + 414, y + 8, { width: pageWidth - 422 });

    y += rowHeight;
  });

  y += 18;

  // Clinical Summary, Labs & Follow-Up
  if (rx.clinicalSummary) {
    doc.fillColor(darkSlate).font('Helvetica-Bold').fontSize(9.5).text('Clinical Notes:', left, y);
    y += 14;
    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(9)
      .text(rx.clinicalSummary, left, y, { width: pageWidth });
    y = doc.y + 12;
  }

  if (rx.labTestsRecommended && rx.labTestsRecommended.length > 0) {
    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(`Recommended Lab Investigations: `, left, y, { continued: true })
      .font('Helvetica')
      .fillColor(mutedSlate)
      .text(rx.labTestsRecommended.join(', '));
    y = doc.y + 8;
  }

  if (rx.followUpDate) {
    doc
      .fillColor(teal)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(`Recommended Follow-Up Date: ${rx.followUpDate}`, left, y);
    y = doc.y + 14;
  }

  // Verification Footer Box anchored near bottom
  const footerY = Math.max(y + 16, doc.page.height - 110);
  doc.roundedRect(left, footerY, pageWidth, 62, 6).fillAndStroke('#F1F5F9', lineBorder);

  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text('DIGITAL SIGNATURE & CRYPTOGRAPHIC VERIFICATION', left + 12, footerY + 10);
  doc
    .fillColor(mutedSlate)
    .font('Helvetica')
    .fontSize(8)
    .text(
      `Digitally Signed by ${rx.doctor?.fullName || 'Physician'} (${rx.doctor?.licenseNumber || 'Verified'})`,
      left + 12,
      footerY + 24
    );
  doc
    .fillColor(teal)
    .font('Courier')
    .fontSize(7.5)
    .text(`SHA-256: ${rx.verificationHash}`, left + 12, footerY + 39, {
      width: pageWidth - 24,
    });
}

export async function generatePrescriptionPdfBuffer(
  prescriptionId: string,
  actor: AuthenticatedActor
): Promise<{ buffer: Buffer; prescription: PrescriptionDTO }> {
  const rx = await getPrescriptionForActor(prescriptionId, actor);

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `PulseHealth Prescription ${rx.prescriptionNumber}`,
        Author: rx.doctor?.fullName || 'PulseHealth Clinician',
        Subject: `Digital Prescription for ${rx.patient?.fullName || 'Patient'}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    drawPrescriptionPdf(doc, rx);
    doc.end();
  });

  return { buffer, prescription: rx };
}

export async function streamPrescriptionPdfToResponse(
  prescriptionId: string,
  actor: AuthenticatedActor,
  res: Response,
  options?: { inline?: boolean; ipAddress?: string }
): Promise<void> {
  const rx = await getPrescriptionForActor(prescriptionId, actor);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${options?.inline ? 'inline' : 'attachment'}; filename="${rx.prescriptionNumber}.pdf"`
  );
  res.setHeader('X-Rx-Verification-Hash', rx.verificationHash);
  res.setHeader('Cache-Control', 'no-store');

  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: {
      Title: `PulseHealth Prescription ${rx.prescriptionNumber}`,
      Author: rx.doctor?.fullName || 'PulseHealth Clinician',
    },
  });

  doc.pipe(res);
  drawPrescriptionPdf(doc, rx);
  doc.end();

  await recordAuditLog({
    actorId: actor.userId,
    actorRole: actor.role,
    actorEmail: actor.email,
    action: 'prescription.pdf_streamed',
    resourceType: 'Prescription',
    resourceId: rx.id,
    ipAddress: options?.ipAddress,
    metadata: { prescriptionNumber: rx.prescriptionNumber },
  });
}
