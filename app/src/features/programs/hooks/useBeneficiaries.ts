import { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { api } from '@api';
import { usePeopleServed, usePersonPrograms } from './usePeopleServed';
import { DEMO_BENEFICIARIES } from '../DemoBeneficiaries';

/**
 * The import preview carries this many parsed rows to the preview card
 * (`allRows` still holds every row, and the import sends every row). The
 * card itself shows the first five and states the total, so nothing is
 * hidden silently (D1.4c).
 */
const IMPORT_PREVIEW_ROWS = 100;

export interface ProgramInfo {
  id: string;
  name: string;
  [key: string]: unknown;
}

/**
 * One roster row. `id` is the ENROLLMENT id (the roster removes an enrollment,
 * never a person); `person_id` is the org-scoped person the enrollment belongs
 * to, shared across every program that serves them.
 */
export interface Beneficiary {
  id: string;
  person_id?: string | null;
  enrollment_id?: string | null;
  restricted?: boolean;
  /** Every program this person is enrolled in, org-wide (from list_people). */
  programs?: string[];
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  status?: string;
  enrollment_date?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface ImportRow {
  first_name?: string;
  FirstName?: string;
  'First Name'?: string;
  last_name?: string;
  LastName?: string;
  'Last Name'?: string;
  email?: string;
  Email?: string;
  phone?: string;
  Phone?: string;
  city?: string;
  City?: string;
  state?: string;
  State?: string;
  [key: string]: unknown;
}

export interface ImportPreviewData {
  fileName: string;
  rows: ImportRow[];
  totalRows: number;
  allRows: ImportRow[];
}

export interface BeneficiaryForm {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  notes: string;
  /** Confidential: visible only to org leadership and the caseworker on the enrollment. */
  restricted: boolean;
}

const EMPTY_FORM: BeneficiaryForm = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  city: '',
  state: '',
  notes: '',
  restricted: false,
};

export function useBeneficiaries(
  programs: ProgramInfo[],
  nonprofitId: string,
  isDemoMode: boolean,
  onImport?: (importedCount: number) => void,
) {
  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id || '');
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [importPreview, setImportPreview] = useState<ImportPreviewData | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [addForm, setAddForm] = useState<BeneficiaryForm>(EMPTY_FORM);

  const _selectedProgram = programs.find((p) => p.id === selectedProgramId);

  useEffect(() => {
    if (!selectedProgramId || isDemoMode) {
      if (isDemoMode) {
        setBeneficiaries(DEMO_BENEFICIARIES);
      }
      return;
    }
    loadBeneficiaries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProgramId]);

  const peopleServed = usePeopleServed(nonprofitId, isDemoMode, beneficiaries.length);
  const programsByPerson = usePersonPrograms(nonprofitId, isDemoMode, beneficiaries.length);

  const loadBeneficiaries = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.invoke('nonprofit-api', {
        action: 'manage-programs',
        programAction: 'list_beneficiaries',
        nonprofitId,
        programId: selectedProgramId,
      });
      setBeneficiaries(data?.beneficiaries || []);
    } catch (err) {
      console.error('Failed to load beneficiaries:', err);
      setBeneficiaries([]);
      setError('Beneficiaries could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddBeneficiary = async () => {
    if (!addForm.first_name.trim()) return;
    if (isDemoMode) {
      setBeneficiaries((prev) => [
        {
          ...addForm,
          id: `demo-${Date.now()}`,
          status: 'active',
          enrollment_date: new Date().toISOString(),
        },
        ...prev,
      ]);
      setAddForm(EMPTY_FORM);
      setShowAddForm(false);
      return;
    }
    try {
      const { data } = await api.invoke('nonprofit-api', {
        action: 'manage-programs',
        programAction: 'add_beneficiary',
        nonprofitId,
        programId: selectedProgramId,
        data: { beneficiary: { ...addForm, status: 'active' } },
      });
      if (data?.beneficiary) {
        setBeneficiaries((prev) => [data.beneficiary, ...prev]);
      }
      setAddForm(EMPTY_FORM);
      setShowAddForm(false);
    } catch (err) {
      console.error('Failed to add beneficiary:', err);
    }
  };

  const handleRemove = async (id: string) => {
    if (isDemoMode) {
      setBeneficiaries((prev) => prev.filter((b) => b.id !== id));
      return;
    }
    try {
      await api.invoke('nonprofit-api', {
        action: 'manage-programs',
        programAction: 'remove_beneficiary',
        nonprofitId,
        data: { id },
      });
      setBeneficiaries((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      console.error('Failed to remove beneficiary:', err);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        if (!evt.target?.result) return;
        const wb = XLSX.read(evt.target.result, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' }) as ImportRow[];
        setImportPreview({
          fileName: file.name,
          rows: rows.slice(0, IMPORT_PREVIEW_ROWS),
          totalRows: rows.length,
          allRows: rows,
        });
      } catch (err) {
        console.error('XLSX parse error:', err);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const confirmImport = async () => {
    if (!importPreview?.allRows) return;
    if (isDemoMode) {
      const newBeneficiaries = importPreview.allRows.map((r: ImportRow, i: number) => ({
        id: `import-${Date.now()}-${i}`,
        first_name: r.first_name || r.FirstName || r['First Name'] || 'Unknown',
        last_name: r.last_name || r.LastName || r['Last Name'] || '',
        email: r.email || r.Email || '',
        phone: r.phone || r.Phone || '',
        city: r.city || r.City || '',
        state: r.state || r.State || '',
        status: 'active',
        enrollment_date: new Date().toISOString(),
      }));
      setBeneficiaries((prev) => [...newBeneficiaries, ...prev]);
      setImportPreview(null);
      return;
    }
    try {
      const { data } = await api.invoke('nonprofit-api', {
        action: 'manage-programs',
        programAction: 'bulk_import',
        nonprofitId,
        programId: selectedProgramId,
        data: { beneficiaries: importPreview.allRows },
      });
      if (data?.beneficiaries) {
        setBeneficiaries((prev) => [...data.beneficiaries, ...prev]);
      }
      setImportPreview(null);
      onImport?.(data?.imported || 0);
    } catch (err) {
      console.error('Bulk import failed:', err);
    }
  };

  const downloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const template = [
      {
        'First Name': 'Jane',
        'Last Name': 'Doe',
        Email: 'jane@example.com',
        Phone: '555-0101',
        City: 'Portland',
        State: 'OR',
        Notes: 'Enrolled via outreach',
      },
      {
        'First Name': 'John',
        'Last Name': 'Smith',
        Email: '',
        Phone: '555-0202',
        City: 'Seattle',
        State: 'WA',
        Notes: '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    XLSX.utils.book_append_sheet(wb, ws, 'Beneficiaries');
    XLSX.writeFile(wb, 'beneficiary_import_template.xlsx');
  };

  const filtered = beneficiaries
    .filter((b) => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        (b.first_name || '').toLowerCase().includes(q) ||
        (b.last_name || '').toLowerCase().includes(q) ||
        (b.email || '').toLowerCase().includes(q)
      );
    })
    .map((b) => {
      const programs = b.person_id ? programsByPerson.get(b.person_id) : undefined;
      return programs ? { ...b, programs } : b;
    });

  const appendDemoBeneficiary = (row: Beneficiary) => {
    setBeneficiaries((prev) => [row, ...prev]);
  };

  return {
    nonprofitId,
    isDemoMode,
    reload: loadBeneficiaries,
    appendDemoBeneficiary,
    selectedProgramId,
    setSelectedProgramId,
    peopleServed,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    showAddForm,
    setShowAddForm,
    importPreview,
    setImportPreview,
    fileInputRef,
    addForm,
    setAddForm,
    filtered,
    handleAddBeneficiary,
    handleRemove,
    handleFileSelect,
    confirmImport,
    downloadTemplate,
  };
}

type RawUseBeneficiariesReturn = ReturnType<typeof useBeneficiaries>;
type OptionalBeneKeys = 'nonprofitId' | 'isDemoMode' | 'reload' | 'appendDemoBeneficiary';

/** Shared shape passed to the Enrolled / Import beneficiary sub-tabs. */
export type UseBeneficiariesReturn = Omit<RawUseBeneficiariesReturn, OptionalBeneKeys> &
  Partial<Pick<RawUseBeneficiariesReturn, OptionalBeneKeys>>;
