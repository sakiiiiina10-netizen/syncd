import { jsPDF } from 'jspdf';
import { Student, FeePayment, AttendanceRecord, FeeSetup } from './types';
import { calculateStudentFee, getOverallFeeStatus } from './feeCalc';
import { UNITS, SCHOOL_NAME } from './constants';

interface PdfOptions {
  student: Student;
  feeSetups: FeeSetup[];
  payments: FeePayment[];
  attendance: AttendanceRecord[];
}

export function exportStudentPdf({ student, feeSetups, payments, attendance }: PdfOptions) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const year = new Date().getFullYear();

  const feeData = calculateStudentFee(student, feeSetups, payments, year);
  const overallStatus = getOverallFeeStatus(feeData);
  const presentCount = attendance.filter((a) => a.status === 'present').length;
  const attendancePct = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 0;

  let y = 0;

  // Header
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 90, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(SCHOOL_NAME, margin, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Student Report', margin, 62);
  y = 120;

  // Student info
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(student.name, margin, y);
  y += 22;

  const rows: Array<[string, string]> = [
    ['Admission Number', student.admission_number],
    ['Class', `${student.class} - ${student.section}${student.stream ? ` (${student.stream}${student.subject_group ? ` - ${student.subject_group}` : ''})` : ''}`],
    ["Father's Name", student.fathers_name || '-'],
    ["Mother's Name", student.mothers_name || '-'],
    ['Phone', student.phone_number || '-'],
    ['Email', student.email || '-'],
    ['Fee Category', student.fee_category + (student.second_ward_discount ? ' (2nd Ward)' : '')],
  ];

  doc.setFontSize(10);
  rows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, margin + 130, y);
    y += 18;
  });

  // Summary stats
  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Summary', margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Attendance: ${attendancePct}% (${presentCount} of ${attendance.length} days present)`, margin, y);
  y += 16;
  doc.text(`Overall Fee Status: ${overallStatus}`, margin, y);
  y += 16;
  doc.text(`Expected: Rs ${feeData.totalExpected.toLocaleString('en-IN')}   Paid: Rs ${feeData.totalPaid.toLocaleString('en-IN')}   Pending: Rs ${feeData.totalPending.toLocaleString('en-IN')}`, margin, y);
  y += 26;

  // Fee table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Fee Structure (${year})`, margin, y);
  y += 18;

  const colX = [margin, margin + 80, margin + 220, margin + 300, margin + 370, margin + 430];
  doc.setFontSize(9);
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y - 10, pageWidth - margin * 2, 20, 'F');
  const head = ['Unit', 'Months', 'Expected', 'Paid', 'Due Date', 'Mode'];
  head.forEach((h, i) => doc.text(h, colX[i], y + 2));
  y += 24;

  doc.setFont('helvetica', 'normal');
  feeData.units.forEach((u) => {
    const unitInfo = UNITS.find((un) => un.number === u.unit);
    const payment = payments.find((p) => p.unit_number === u.unit);
    const mode = payment?.payment_mode
      ? payment.payment_mode === 'online'
        ? `Online${payment.bank_name ? ` (${payment.bank_name})` : ''}`
        : 'Offline'
      : '-';
    const cells = [
      unitInfo?.label ?? `Unit ${u.unit}`,
      unitInfo?.months ?? '',
      `Rs ${u.expected.toLocaleString('en-IN')}`,
      `Rs ${u.paid.toLocaleString('en-IN')}`,
      u.dueDate,
      mode,
    ];
    cells.forEach((c, i) => {
      const text = doc.splitTextToSize(c, 110)[0] ?? '';
      doc.text(text, colX[i], y);
    });
    y += 18;
  });

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Pending: Rs ${feeData.totalPending.toLocaleString('en-IN')}`, margin, y);
  y += 30;

  // Recent attendance
  if (attendance.length > 0) {
    doc.setFontSize(12);
    doc.text('Recent Attendance', margin, y);
    y += 18;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');

    const perRow = 6;
    attendance.slice(0, 30).forEach((a, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const x = margin + col * 85;
      const ry = y + row * 18;
      if (ry > doc.internal.pageSize.getHeight() - margin) return;
      doc.setFillColor(
        a.status === 'present' ? 34 : a.status === 'absent' ? 239 : 249,
        a.status === 'present' ? 197 : a.status === 'absent' ? 68 : 115,
        a.status === 'present' ? 94 : a.status === 'absent' ? 68 : 22
      );
      doc.roundedRect(x, ry - 9, 78, 14, 4, 4, 'F');
      doc.setTextColor(255, 255, 255);
      doc.text(`${a.date} ${a.status.slice(0, 1).toUpperCase()}`, x + 6, ry);
      doc.setTextColor(30, 41, 59);
    });
  }

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 30;
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on ${new Date().toLocaleDateString('en-IN')} - ${SCHOOL_NAME}`, margin, footerY);

  doc.save(`${student.name.replace(/\s+/g, '_')}_${student.admission_number}_report.pdf`);
}
