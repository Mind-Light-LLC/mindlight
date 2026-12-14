export type CsvRow = Record<string, string | undefined>;
export type ImportMode = 'csv' | 'google';
export type DataSource = 'file' | 'google_sheets';

export interface GoogleSheetFile {
  id: string;
  name: string;
  modified: string;
}

export interface VolunteerField {
  label: string;
  key: string;
  required?: boolean;
}

export const VOLUNTEER_FIELDS: VolunteerField[] = [
  { label: 'First Name', key: 'first_name', required: true },
  { label: 'Last Name', key: 'last_name' },
  { label: 'Email', key: 'email' },
  { label: 'Phone', key: 'phone' },
  { label: 'Address', key: 'address' },
  { label: 'City', key: 'city' },
  { label: 'State', key: 'state' },
  { label: 'Zip', key: 'zip' },
  { label: 'Role', key: 'role' },
  { label: 'Availability', key: 'availability' },
  { label: 'Skills', key: 'skills' },
  { label: 'Start Date', key: 'start_date' },
  { label: 'Notes', key: 'notes' },
];

export const GoogleSheetsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path
      d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"
      fill="var(--ml-brand-google-sheets, #0F9D58)"
    />
    <path d="M14 2v6h6" fill="var(--ml-color-success-soft, #87CEAB)" />
    <rect x="8" y="12" width="8" height="1.5" rx=".5" fill="#fff" />
    <rect x="8" y="15" width="8" height="1.5" rx=".5" fill="#fff" />
    <rect x="8" y="12" width="1.5" height="4.5" rx=".5" fill="#fff" />
    <rect x="11.25" y="12" width="1.5" height="4.5" rx=".5" fill="#fff" />
  </svg>
);

export const autoMapHeaders = (headers: string[]): Record<string, string> => {
  const mapping: Record<string, string> = {};
  headers.forEach((header) => {
    const normalized = header.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized.includes('firstname') || normalized === 'first') mapping.first_name = header;
    else if (normalized.includes('lastname') || normalized === 'last') mapping.last_name = header;
    else if (normalized.includes('email')) mapping.email = header;
    else if (
      normalized.includes('phone') ||
      normalized.includes('mobile') ||
      normalized.includes('cell')
    )
      mapping.phone = header;
    else if (normalized.includes('address') || normalized.includes('street'))
      mapping.address = header;
    else if (normalized.includes('city')) mapping.city = header;
    else if (normalized.includes('state') || normalized.includes('province'))
      mapping.state = header;
    else if (normalized.includes('zip') || normalized.includes('postal')) mapping.zip = header;
    else if (
      normalized.includes('role') ||
      normalized.includes('position') ||
      normalized.includes('title')
    )
      mapping.role = header;
    else if (normalized.includes('avail')) mapping.availability = header;
    else if (normalized.includes('skill')) mapping.skills = header;
    else if (normalized.includes('start') || normalized.includes('joined'))
      mapping.start_date = header;
    else if (normalized.includes('note') || normalized.includes('comment')) mapping.notes = header;
    else if (
      (normalized === 'name' || normalized === 'fullname' || normalized === 'volunteername') &&
      !mapping.first_name
    ) {
      mapping.first_name = header;
    }
  });
  return mapping;
};

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
