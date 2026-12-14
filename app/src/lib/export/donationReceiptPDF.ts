/**
 * Donation receipt PDF.
 *
 * The deductibility claims on this document are CONDITIONAL on the issuing
 * organization having an EIN on file, and that is the whole point of the
 * `hasEin` branch below. Until 2026-08-18 this file printed, unconditionally
 * and for every org: "TAX-DEDUCTIBLE DONATION RECEIPT" in the header, "This
 * donation is tax-deductible to the full extent permitted by law", and a legal
 * footer asserting the org "is recognized as a tax-exempt organization under
 * Section 501(c)(3)". None of it was derived from anything. An org that had
 * never entered an EIN handed its donors a document asserting its own exempt
 * status, over our name, and the donor is the one who carries that to the IRS.
 *
 * An EIN on file is not a determination letter, so it is a floor and not a
 * proof. It is the strongest signal this artifact has, and printing the claim
 * without even that is indefensible. When it is absent the document still
 * acknowledges the gift in full; it just stops speaking for the organization
 * about its tax status.
 */

import {
  GOLD,
  DARK,
  GRAY,
  LIGHT_GRAY,
  GREEN,
  WHITE,
  MARGIN,
  fmt,
  fmtDate,
  fmtDateShort,
  createDoc,
  addLine,
} from './pdfHelpers';
import { trackPdfExport } from '../usageTracker';

/**
 * Generate an IRS-compliant donation receipt PDF.
 *
 * @param {object} receipt - Receipt data
 * @param {object} nonprofit - Nonprofit org data
 * @returns {jsPDF} The generated PDF document
 */
export function generateDonationReceiptPDF(receipt, nonprofit) {
  const doc = createDoc();
  const pageWidth = doc.internal.pageSize.getWidth();
  const centerX = pageWidth / 2;

  const ein = nonprofit?.ein || receipt.nonprofit_ein || null;
  /** Gates every deductibility and exempt-status claim on this document. */
  const hasEin = typeof ein === 'string' && ein.trim().length > 0;
  const orgLabel = nonprofit?.name || receipt.nonprofit_name || 'This organization';

  // Cover header
  doc.setFillColor(...DARK);
  doc.rect(0, 0, pageWidth, 50, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 50, pageWidth, 2, 'F');

  // Logo/org name
  doc.setFontSize(22);
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.text(nonprofit?.name?.toUpperCase() || 'MIND LIGHT', centerX, 25, { align: 'center' });

  doc.setFontSize(9);
  doc.setTextColor(200, 200, 200);
  doc.setFont('helvetica', 'normal');
  doc.text(hasEin ? 'TAX-DEDUCTIBLE DONATION RECEIPT' : 'DONATION RECEIPT', centerX, 35, {
    align: 'center',
  });

  if (hasEin) {
    doc.setFontSize(8);
    doc.text(`EIN: ${ein}`, centerX, 43, { align: 'center' });
  }

  let y = 62;

  // Receipt number & date
  doc.setFontSize(8);
  doc.setTextColor(...GRAY);
  doc.text(
    `Receipt #: ${receipt.receipt_number || `MLR-${Date.now().toString(36).toUpperCase()}`}`,
    MARGIN,
    y,
  );
  doc.text(`Date Issued: ${fmtDate(new Date())}`, pageWidth - MARGIN, y, { align: 'right' });

  // Donation amount — hero display
  y += 18;
  doc.setFontSize(36);
  doc.setTextColor(...GREEN);
  doc.setFont('helvetica', 'bold');
  doc.text(fmt(receipt.amount), centerX, y, { align: 'center' });

  y += 8;
  doc.setFontSize(9);
  doc.setTextColor(...GRAY);
  doc.setFont('helvetica', 'normal');
  if (hasEin) {
    doc.text(
      `Tax Deductible Amount: ${fmt(receipt.tax_deductible_amount || receipt.amount)}`,
      centerX,
      y,
      { align: 'center' },
    );
  }

  // Goods-and-services disclosure. The first line is a statement of FACT about
  // the gift and holds regardless of tax status, so it always prints. The
  // second is a claim about the organization and prints only behind `hasEin`.
  y += 10;
  doc.setFillColor(232, 245, 233);
  doc.roundedRect(MARGIN, y, pageWidth - MARGIN * 2, 14, 3, 3, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(46, 125, 50);
  doc.setFont('helvetica', 'bold');
  doc.text(
    '✓  No goods or services were provided in exchange for this contribution.',
    centerX,
    y + 6,
    { align: 'center' },
  );
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text(
    hasEin
      ? 'This donation is tax-deductible to the full extent permitted by law.'
      : 'Contact the organization for its tax identification number and exempt status.',
    centerX,
    y + 11,
    { align: 'center' },
  );

  // Details grid
  y += 24;
  const colLeft = MARGIN;
  const colRight = pageWidth / 2 + 5;

  // Donor info
  doc.setFontSize(7);
  doc.setTextColor(...GOLD);
  doc.setFont('helvetica', 'bold');
  doc.text('DONOR INFORMATION', colLeft, y);
  y += 6;
  doc.setFontSize(10);
  doc.setTextColor(...DARK);
  doc.text(receipt.donor_name || 'Anonymous', colLeft, y);
  y += 5;
  doc.setFontSize(8);
  doc.setTextColor(...GRAY);
  if (receipt.donor_email) doc.text(receipt.donor_email, colLeft, y);
  y += 5;
  if (receipt.donor_address) doc.text(receipt.donor_address, colLeft, y);

  // Org info (right column)
  let yRight = y - 16;
  doc.setFontSize(7);
  doc.setTextColor(...GOLD);
  doc.setFont('helvetica', 'bold');
  doc.text('RECEIVING ORGANIZATION', colRight, yRight);
  yRight += 6;
  doc.setFontSize(10);
  doc.setTextColor(...DARK);
  doc.text(nonprofit?.name || receipt.nonprofit_name || 'Organization', colRight, yRight);
  yRight += 5;
  doc.setFontSize(8);
  doc.setTextColor(...GRAY);
  doc.setFont('helvetica', 'normal');
  if (hasEin) {
    doc.text(`EIN: ${ein}`, colRight, yRight);
    yRight += 5;
  }
  // `mailing_address` is the column on `nonprofits`; `address` is what the
  // donor-hub mapper normalises it to. Reading only `address` here meant every
  // receipt a NONPROFIT issued for its own donors silently omitted the
  // organization's address, while the donor-side copy of the same receipt
  // carried it. Read both.
  const orgAddress =
    nonprofit?.address || nonprofit?.mailing_address || receipt.nonprofit_address || null;
  if (orgAddress) {
    doc.text(orgAddress, colRight, yRight);
  }

  // Donation details
  y += 16;
  addLine(doc, y, LIGHT_GRAY, pageWidth);
  y += 8;

  const details = [
    ['Donation Date', fmtDate(receipt.donation_date || receipt.created_at)],
    ['Payment Method', receipt.payment_method || 'Online Payment'],
    [
      'Tax Year',
      String(
        receipt.tax_year || new Date(receipt.donation_date || receipt.created_at).getFullYear(),
      ),
    ],
    ['Currency', receipt.currency || 'USD'],
    ['Transaction ID', receipt.stripe_payment_id || receipt.id || 'N/A'],
  ];

  doc.setFontSize(7);
  doc.setTextColor(...GOLD);
  doc.setFont('helvetica', 'bold');
  doc.text('DONATION DETAILS', MARGIN, y);
  y += 7;

  details.forEach(([label, value]) => {
    doc.setFontSize(8);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'normal');
    doc.text(label, MARGIN + 2, y);
    doc.setTextColor(...DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(value, MARGIN + 55, y);
    y += 6;
  });

  // Legal footer
  y += 10;
  addLine(doc, y, GOLD, pageWidth);
  y += 8;
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);
  doc.setFont('helvetica', 'normal');
  const legalLines = hasEin
    ? [
        `${orgLabel} is recognized as a tax-exempt organization under Section 501(c)(3)`,
        'of the Internal Revenue Code. Contributions are deductible under Section 170 of the Code.',
        'Please retain this receipt for your tax records. The donor is responsible for determining the',
        'deductibility of their contributions. Consult a tax advisor for specific guidance.',
      ]
    : [
        `${orgLabel} has not recorded a tax identification number with Mind Light, so this`,
        'receipt makes no statement about its exempt status or the deductibility of this gift.',
        'Please retain this receipt for your records and contact the organization directly for a',
        'tax acknowledgment. Consult a tax advisor for specific guidance.',
      ];
  legalLines.forEach((line) => {
    doc.text(line, centerX, y, { align: 'center' });
    y += 4;
  });

  y += 6;
  doc.setFontSize(8);
  doc.setTextColor(...GOLD);
  doc.setFont('helvetica', 'bold');
  doc.text('Generated by Mind Light Platform', centerX, y, { align: 'center' });

  return doc;
}

/**
 * Download a donation receipt as PDF.
 */
export function downloadDonationReceipt(receipt, nonprofit) {
  const doc = generateDonationReceiptPDF(receipt, nonprofit);
  const name = (receipt.donor_name || 'Donor').replace(/\s+/g, '_');
  doc.save(
    `Donation_Receipt_${name}_${fmtDateShort(receipt.donation_date).replace(/\s+/g, '_')}.pdf`,
  );
  trackPdfExport(nonprofit?.id, 'donation_receipt');
}
