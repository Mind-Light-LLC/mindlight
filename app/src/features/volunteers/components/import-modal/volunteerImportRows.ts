import { CsvRow, DataSource } from './shared';

export function buildVolunteerRows(
  data: CsvRow[],
  mapping: Record<string, string>,
  nonprofitId: string,
  dataSource: DataSource,
  file: File | null,
) {
  return data
    .map((row) => {
      const volunteer = {
        nonprofit_id: nonprofitId,
        first_name: (row[mapping.first_name] || '').trim(),
        last_name: mapping.last_name ? (row[mapping.last_name] || '').trim() : null,
        email: mapping.email ? (row[mapping.email] || '').trim().toLowerCase() : null,
        phone: mapping.phone ? (row[mapping.phone] || '').trim() : null,
        address: mapping.address ? (row[mapping.address] || '').trim() : null,
        city: mapping.city ? (row[mapping.city] || '').trim() : null,
        state: mapping.state ? (row[mapping.state] || '').trim() : null,
        zip: mapping.zip ? (row[mapping.zip] || '').trim() : null,
        role: mapping.role ? (row[mapping.role] || '').trim() : null,
        availability: mapping.availability ? (row[mapping.availability] || '').trim() : null,
        skills: mapping.skills
          ? (row[mapping.skills] || '')
              .split(',')
              .map((skill) => skill.trim())
              .filter(Boolean)
          : null,
        start_date: mapping.start_date ? row[mapping.start_date] || null : null,
        notes: mapping.notes ? (row[mapping.notes] || '').trim() : null,
        source: getImportSource(dataSource, file),
        status: 'active',
      };

      if (volunteer.first_name && !volunteer.last_name && volunteer.first_name.includes(' ')) {
        const parts = volunteer.first_name.split(' ');
        volunteer.first_name = parts[0] ?? '';
        volunteer.last_name = parts.slice(1).join(' ');
      }

      return volunteer;
    })
    .filter((volunteer) => volunteer.first_name);
}

function getImportSource(dataSource: DataSource, file: File | null) {
  if (dataSource === 'google_sheets') return 'google_sheets';
  if (file?.name?.endsWith('.csv')) return 'csv';
  if (file?.name?.endsWith('.xlsx') || file?.name?.endsWith('.xls')) return 'xlsx';
  return 'manual';
}
