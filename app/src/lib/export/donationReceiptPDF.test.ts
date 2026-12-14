import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Mock pdfHelpers (vi.mock is hoisted — must be inline) ──────────────────
vi.mock('./pdfHelpers', () => {
  const mockDoc = {
    internal: {
      pageSize: { getWidth: () => 210, getHeight: () => 297 },
      getNumberOfPages: () => 1,
    },
    setFontSize: vi.fn(),
    setTextColor: vi.fn(),
    setFont: vi.fn(),
    setFillColor: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    setPage: vi.fn(),
    text: vi.fn(),
    rect: vi.fn(),
    roundedRect: vi.fn(),
    line: vi.fn(),
    save: vi.fn(),
    addPage: vi.fn(),
    splitTextToSize: vi.fn((t) => [String(t ?? '')]),
  };
  return {
    GOLD: [212, 175, 55],
    DARK: [26, 26, 26],
    GRAY: [130, 130, 130],
    LIGHT_GRAY: [200, 200, 200],
    GREEN: [39, 174, 96],
    RED: [220, 53, 69],
    WHITE: [255, 255, 255],
    MARGIN: 20,
    fmt: vi.fn((n) => `$${Number(n || 0).toFixed(2)}`),
    fmtDate: vi.fn((d) => (d ? String(d) : 'N/A')),
    fmtDateShort: vi.fn((d) => (d ? String(d) : 'N/A')),
    createDoc: vi.fn(() => mockDoc),
    addLine: vi.fn(),
    addFooter: vi.fn(),
    checkPageBreak: vi.fn((_doc, y) => y),
    __mockDoc: mockDoc,
  };
});

import { generateDonationReceiptPDF, downloadDonationReceipt } from './donationReceiptPDF';
import { createDoc, fmt } from './pdfHelpers';

const getMockDoc = () => createDoc();

// ═══════════════════════════════════════════════════════════════════════════
// DONATION RECEIPT PDF — TESTS
// ═══════════════════════════════════════════════════════════════════════════

const NONPROFIT = { name: 'Test Nonprofit', ein: '12-3456789', address: '123 Main St' };
const RECEIPT = {
  amount: 100,
  donor_name: 'Jane Donor',
  donor_email: 'jane@example.com',
  donor_address: '456 Oak Ave',
  receipt_number: 'MLR-TEST001',
  tax_deductible_amount: 100,
  donation_date: '2026-03-15',
  stripe_payment_id: 'pi_test123',
  payment_method: 'Credit Card',
  currency: 'USD',
};

describe('donationReceiptPDF', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('generateDonationReceiptPDF', () => {
    it('returns a doc object', () => {
      const doc = generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      expect(doc).toHaveProperty('save');
    });

    it('renders nonprofit name in header', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('TEST NONPROFIT'))).toBe(true);
    });

    it('renders donation amount via fmt', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      expect(fmt).toHaveBeenCalledWith(100);
    });

    it('renders receipt number', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('MLR-TEST001'))).toBe(true);
    });

    it('renders donor name', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('Jane Donor'))).toBe(true);
    });

    it('renders EIN', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('12-3456789'))).toBe(true);
    });

    it('handles missing nonprofit', () => {
      expect(() => generateDonationReceiptPDF(RECEIPT, null)).not.toThrow();
    });

    it('handles minimal receipt', () => {
      expect(() => generateDonationReceiptPDF({ amount: 50 }, NONPROFIT)).not.toThrow();
    });

    it('renders tax deductibility notice', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('tax-deductible'))).toBe(true);
    });

    it('renders 501(c)(3) legal text', () => {
      generateDonationReceiptPDF(RECEIPT, NONPROFIT);
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('501(c)(3)'))).toBe(true);
    });

    it('falls back to MIND LIGHT with empty nonprofit', () => {
      generateDonationReceiptPDF(RECEIPT, {});
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('MIND LIGHT'))).toBe(true);
    });

    it('reads the org address from mailing_address, the real column', () => {
      generateDonationReceiptPDF(
        { ...RECEIPT, nonprofit_address: null },
        { name: 'Test Nonprofit', ein: '12-3456789', mailing_address: '9 Harbor Rd' },
      );
      const calls = getMockDoc().text.mock.calls;
      expect(calls.some((c) => String(c[0]).includes('9 Harbor Rd'))).toBe(true);
    });

    // Regression guard for the unconditional claims this document used to make.
    // An org with no EIN on file is not established as exempt, and a receipt
    // that says otherwise sends the donor to the IRS on our word.
    describe('when the organization has no EIN on file', () => {
      const NO_EIN = { name: 'Unverified Org' };
      const receipt = { ...RECEIPT, nonprofit_ein: null };
      const textOf = () => getMockDoc().text.mock.calls.map((c) => String(c[0]));

      it('does not assert 501(c)(3) recognition', () => {
        generateDonationReceiptPDF(receipt, NO_EIN);
        expect(textOf().some((t) => t.includes('501(c)(3)'))).toBe(false);
      });

      it('does not assert the gift is tax-deductible', () => {
        generateDonationReceiptPDF(receipt, NO_EIN);
        expect(textOf().some((t) => /tax-deductible/i.test(t))).toBe(false);
        expect(textOf().some((t) => t.includes('Section 170'))).toBe(false);
      });

      it('omits the tax deductible amount line', () => {
        generateDonationReceiptPDF(receipt, NO_EIN);
        expect(textOf().some((t) => t.includes('Tax Deductible Amount'))).toBe(false);
      });

      it('still acknowledges the gift and points the donor at the organization', () => {
        generateDonationReceiptPDF(receipt, NO_EIN);
        const text = textOf();
        expect(text.some((t) => t.includes('DONATION RECEIPT'))).toBe(true);
        expect(text.some((t) => t.includes('Jane Donor'))).toBe(true);
        expect(text.some((t) => t.includes('contact the organization'))).toBe(true);
      });

      it('still states that no goods or services were provided', () => {
        generateDonationReceiptPDF(receipt, NO_EIN);
        expect(textOf().some((t) => t.includes('No goods or services'))).toBe(true);
      });
    });

    it('keeps the deductibility claims when the EIN rides on the receipt alone', () => {
      generateDonationReceiptPDF({ ...RECEIPT, nonprofit_ein: '98-7654321' }, { name: 'Org' });
      const calls = getMockDoc().text.mock.calls.map((c) => String(c[0]));
      expect(calls.some((t) => t.includes('501(c)(3)'))).toBe(true);
      expect(calls.some((t) => t.includes('98-7654321'))).toBe(true);
    });

    it('treats a whitespace-only EIN as no EIN', () => {
      generateDonationReceiptPDF({ ...RECEIPT, nonprofit_ein: null }, { name: 'Org', ein: '   ' });
      const calls = getMockDoc().text.mock.calls.map((c) => String(c[0]));
      expect(calls.some((t) => t.includes('501(c)(3)'))).toBe(false);
    });
  });

  describe('downloadDonationReceipt', () => {
    it('calls save', () => {
      downloadDonationReceipt(RECEIPT, NONPROFIT);
      expect(getMockDoc().save).toHaveBeenCalled();
    });

    it('filename includes donor name', () => {
      downloadDonationReceipt(RECEIPT, NONPROFIT);
      expect(getMockDoc().save.mock.calls[0][0]).toContain('Jane_Donor');
    });

    it('handles anonymous donor', () => {
      expect(() =>
        downloadDonationReceipt({ ...RECEIPT, donor_name: undefined }, NONPROFIT),
      ).not.toThrow();
    });
  });
});
