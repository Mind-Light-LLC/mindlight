import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import {
  PhilSpreadsheetUploadCard,
  type CanonicalMappingPreviewPlan,
  type SpreadsheetUploadResult,
} from './PhilSpreadsheetUploadCard';

const SAMPLE_UPLOAD: SpreadsheetUploadResult = {
  fileName: 'gala-donors-2026.csv',
  headers: ['Donor ID', 'Given Name', 'Family Name', 'Email Address', 'Birth Date', 'Dietary Note'],
  rows: [
    {
      'Donor ID': 'D-101',
      'Given Name': 'Octavia',
      'Family Name': 'Butler',
      'Email Address': 'octavia@pasadena.org',
      'Birth Date': '1947-06-22',
      'Dietary Note': 'Vegan',
    },
    {
      'Donor ID': 'D-102',
      'Given Name': 'Ursula',
      'Family Name': 'Le Guin',
      'Email Address': 'ursula@portland.org',
      'Birth Date': '1929-10-21',
      'Dietary Note': 'None',
    },
  ],
};

const SAMPLE_PLAN: CanonicalMappingPreviewPlan = {
  profileLabel: null,
  requiresHumanConfirmation: true,
  mappedFields: [
    { object: 'person', field: 'first_name', sourceHeader: 'Given Name', origin: 'inferred' },
    { object: 'person', field: 'last_name', sourceHeader: 'Family Name', origin: 'inferred' },
    { object: 'person', field: 'email', sourceHeader: 'Email Address', origin: 'inferred' },
  ],
  unmappedHeaders: ['Dietary Note'],
  sensitiveMapped: [{ object: 'person', field: 'birth_date', header: 'Birth Date' }],
};

describe('PhilSpreadsheetUploadCard', () => {
  it('renders empty state and shows error alert when an empty CSV is uploaded', async () => {
    const onParsed = vi.fn();
    render(<PhilSpreadsheetUploadCard onParsed={onParsed} />);

    const input = screen.getByTestId('spreadsheet-file-input') as HTMLInputElement;
    const emptyFile = Object.assign(new File(['   '], 'empty.csv', { type: 'text/csv' }), {
      text: () => Promise.resolve('   '),
    });
    fireEvent.change(input, { target: { files: [emptyFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The selected file has no readable headers or data rows.',
      );
    });
    expect(onParsed).not.toHaveBeenCalled();
  });

  it('renders AI-proposed canonical mapping review, allows editing mappings, and confirms import', () => {
    const onParsed = vi.fn();
    const onConfirmImport = vi.fn();
    const onCancel = vi.fn();

    render(
      <PhilSpreadsheetUploadCard
        onParsed={onParsed}
        initialUpload={SAMPLE_UPLOAD}
        previewPlan={SAMPLE_PLAN}
        onConfirmImport={onConfirmImport}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByTestId('mapping-provenance-label')).toHaveTextContent(
      'AI-proposed canonical mapping (requires human review)',
    );
    expect(screen.getByTestId('sensitive-mapping-warning')).toHaveTextContent(
      'Birth Date -> person.birth_date',
    );
    expect(screen.getByTestId('unmapped-columns-notice')).toHaveTextContent('Dietary Note');
    expect(screen.getByText('Octavia')).toBeInTheDocument();

    const firstNameSelect = screen.getByLabelText('Source column for person.first_name');
    fireEvent.change(firstNameSelect, { target: { value: 'Family Name' } });

    fireEvent.click(screen.getByTestId('confirm-canonical-import-btn'));
    expect(onConfirmImport).toHaveBeenCalledTimes(1);
    expect(onConfirmImport.mock.calls[0][0]).toEqual(SAMPLE_UPLOAD);
    expect(onConfirmImport.mock.calls[0][1][0]).toEqual({
      object: 'person',
      field: 'first_name',
      sourceHeader: 'Family Name',
      origin: 'inferred',
    });
  });

  it('widens accept to .xlsx/.xls/.ods/.tsv and converts the first non-empty worksheet into parsed rows', async () => {
    const onParsed = vi.fn();
    render(<PhilSpreadsheetUploadCard onParsed={onParsed} />);

    const input = screen.getByTestId('spreadsheet-file-input') as HTMLInputElement;
    expect(input.getAttribute('accept')).toContain(
      '.csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(input.getAttribute('accept')).toContain('.ods');
    expect(input.getAttribute('accept')).toContain('.tsv');

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[]]), 'Cover');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Asian Pacific Community Counseling'],
        ['Donor Name', 'Gift Amount', 'City'],
        ['Octavia Butler', '$1,250.00', 'Pasadena, CA'],
      ]),
      'QuickBooks Donors',
    );
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const xlsxFile = new File([bytes], 'QuickBooks_Donors.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    fireEvent.change(input, { target: { files: [xlsxFile] } });

    await waitFor(() => {
      expect(onParsed).toHaveBeenCalledTimes(1);
    });
    expect(onParsed.mock.calls[0][0]).toMatchObject({
      fileName: 'QuickBooks_Donors.xlsx',
      headers: ['Donor Name', 'Gift Amount', 'City'],
      rows: [
        {
          'Donor Name': 'Octavia Butler',
          'Gift Amount': '$1,250.00',
          City: 'Pasadena, CA',
        },
      ],
      selectedSheetName: 'QuickBooks Donors',
      isMultiSheetWorkbook: false,
    });
    expect(onParsed.mock.calls[0][0].sheets).toHaveLength(1);
  });

  it('preserves all 19 non-empty tabs in a multi-sheet workbook, renders Whole Workbook Summary, and switches tabs', async () => {
    const onParsed = vi.fn();
    render(<PhilSpreadsheetUploadCard onParsed={onParsed} />);

    const wb = XLSX.utils.book_new();
    for (let i = 1; i <= 19; i += 1) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ['Department', 'GL Code', 'Budget'],
          [`Dept ${i} Personnel`, `${5000 + i}`, `$${i * 10000}`],
          [`Dept ${i} Operations`, `${6000 + i}`, `$${i * 2500}`],
        ]),
        `Tab ${i}`,
      );
    }
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([bytes], 'APCC_FY26_Budget.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    fireEvent.change(screen.getByTestId('spreadsheet-file-input'), { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('whole-workbook-summary-badge')).toHaveTextContent(
        'Whole Workbook Summary (19 sheets, 38 total rows)',
      );
    });

    expect(onParsed).toHaveBeenCalledTimes(1);
    expect(onParsed.mock.calls[0][0].isMultiSheetWorkbook).toBe(true);
    expect(onParsed.mock.calls[0][0].sheets).toHaveLength(19);
    expect(screen.getByRole('tablist', { name: 'Workbook sheets' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tab 1 (2 rows)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Dept 1 Personnel')).toBeInTheDocument();

    const tab19 = screen.getByRole('tab', { name: 'Tab 19 (2 rows)' });
    fireEvent.click(tab19);

    expect(tab19).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Dept 19 Personnel')).toBeInTheDocument();
    expect(onParsed).toHaveBeenCalledTimes(2);
    expect(onParsed.mock.calls[1][0]).toMatchObject({
      fileName: 'APCC_FY26_Budget.xlsx',
      selectedSheetName: 'Tab 19',
      isMultiSheetWorkbook: true,
      headers: ['Department', 'GL Code', 'Budget'],
    });
    expect(onParsed.mock.calls[1][0].rows[0]).toEqual({
      Department: 'Dept 19 Personnel',
      'GL Code': '5019',
      Budget: '$190000',
    });
  });

  it('detects stacked sub-tables on a single worksheet and lets the user switch between them', async () => {
    const onParsed = vi.fn();
    render(<PhilSpreadsheetUploadCard onParsed={onParsed} />);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Staffing Schedule'],
        ['Name', 'Title', 'Pay + Benefits', 'Time Allocation'],
        ['Mei Lin', 'Executive Director', '$115,000', '100%'],
        ['', '', '', ''],
        ['Operating GL'],
        ['Account', 'Code', 'Budget'],
        ['Rent & Occupancy', '5100', '$48,000'],
        ['Program Supplies', '5300', '$14,200'],
      ]),
      'Program Budget',
    );
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([bytes], 'Stacked_Budget.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    fireEvent.change(screen.getByTestId('spreadsheet-file-input'), { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole('tablist', { name: 'Detected tables in sheet' })).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: 'Staffing Schedule (1 rows)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Mei Lin')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Operating GL (2 rows)' }));
    expect(screen.getByText('Rent & Occupancy')).toBeInTheDocument();
    expect(onParsed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selectedSheetName: 'Program Budget',
        selectedTableId: 'table-2',
        headers: ['Account', 'Code', 'Budget'],
      }),
    );
  });
});
