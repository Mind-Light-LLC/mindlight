/**
 * CSV Export — generic CSV generation + dataset-specific CSV exporters.
 */

import { fmtDateShort, triggerDownload } from './pdfHelpers';

// ════════════════════════════════════════════════════════════════════════════
// GENERIC CSV
// ════════════════════════════════════════════════════════════════════════════

/**
 * Generate and download a CSV file from rows of data.
 *
 * @param {string} filename - Output filename (without .csv)
 * @param {string[]} headers - Column header labels
 * @param {Array<Array<string|number>>} rows - 2D array of row data
 */
export function exportCSV(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val == null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  triggerDownload(csvContent, `${filename}.csv`, 'text/csv;charset=utf-8;');
}

// ════════════════════════════════════════════════════════════════════════════
// DATASET-SPECIFIC CSV EXPORTS
// ════════════════════════════════════════════════════════════════════════════

/** Export donations as CSV. */
export function exportDonationsCSV(donations, filename = 'Donations_Export') {
  const headers = [
    'Date',
    'Donor Name',
    'Donor Email',
    'Amount',
    'Currency',
    'Status',
    'Type',
    'Campaign',
    'Payment Method',
  ];
  const rows = (donations || []).map((d) => [
    fmtDateShort(d.created_at || d.donation_date),
    d.donor_name || d.funder_name || 'Anonymous',
    d.donor_email || '',
    Number(d.amount || 0).toFixed(2),
    d.currency || 'USD',
    d.status || 'completed',
    d.is_recurring ? 'Recurring' : 'One-time',
    d.campaign || '',
    d.payment_method || 'Online',
  ]);
  exportCSV(filename, headers, rows);
}

/** Export transactions as CSV. */
export function exportTransactionsCSV(transactions, filename = 'Transactions_Export') {
  const headers = ['Date', 'Description', 'Category', 'Type', 'Amount', 'Source', 'Status'];
  const rows = (transactions || []).map((t) => [
    fmtDateShort(t.transaction_date || t.date || t.created_at),
    t.description || t.memo || '',
    t.category || 'General',
    t.transaction_type || 'expense',
    Number(t.amount || 0).toFixed(2),
    t.source || 'Manual',
    t.status || 'finalized',
  ]);
  exportCSV(filename, headers, rows);
}

/** Export grant applications as CSV. */
export function exportGrantsCSV(applications, filename = 'Grant_Applications') {
  const headers = [
    'Grant Title',
    'Funder',
    'Amount Requested',
    'Amount Awarded',
    'Status',
    'Deadline',
    'Submitted',
    'Created',
  ];
  const rows = (applications || []).map((a) => {
    const g = a.grant_opportunities || a;
    return [
      g.title || g.opportunity_title || 'N/A',
      g.funder_name || g.agency_name || 'N/A',
      Number(a.amount_requested || g.award_ceiling || 0).toFixed(2),
      Number(a.amount_awarded || 0).toFixed(2),
      a.status || 'draft',
      fmtDateShort(g.close_date || g.deadline),
      a.submitted_at ? fmtDateShort(a.submitted_at) : 'Not submitted',
      fmtDateShort(a.created_at),
    ];
  });
  exportCSV(filename, headers, rows);
}

interface DonorListCSVEntry {
  name: string;
  email: string;
  address: string;
  totalAmount: number;
  donationCount: number;
}

/** Export donor list as CSV. */
export function exportDonorListCSV({ nonprofit, donations = [], taxYear = null }) {
  const year = taxYear || new Date().getFullYear();
  const yearDonations = donations.filter((d) => {
    const date = new Date(d.created_at || d.donation_date);
    return date.getFullYear() === year && (d.status === 'completed' || !d.status);
  });

  const donorMap: Record<string, DonorListCSVEntry> = {};
  yearDonations.forEach((d) => {
    const key = d.donor_email || d.funder_name || d.donor_name || 'Anonymous';
    if (!donorMap[key]) {
      donorMap[key] = {
        name: d.donor_name || d.funder_name || 'Anonymous',
        email: d.donor_email || '',
        address: d.donor_address || '',
        totalAmount: 0,
        donationCount: 0,
      };
    }
    donorMap[key].totalAmount += Number(d.amount || 0);
    donorMap[key].donationCount += 1;
  });

  const donors = Object.values(donorMap).sort((a, b) => b.totalAmount - a.totalAmount);

  exportCSV(
    `${(nonprofit?.name || 'Org').replace(/\s+/g, '_')}_Donors_${year}`,
    ['Donor Name', 'Email', 'Address', 'Total Donated', 'Number of Gifts'],
    donors.map((d) => [d.name, d.email, d.address, d.totalAmount.toFixed(2), d.donationCount]),
  );
}
