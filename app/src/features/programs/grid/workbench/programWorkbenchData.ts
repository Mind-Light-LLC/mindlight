/**
 * Shared data parsing, live roster hook, program capacity helpers, and CSV export
 * utilities for the five Programs action workbenches.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { programsApi } from '@api';
import type { Beneficiary } from '../../hooks/useBeneficiaries';
import type { ProgramsPageProgram } from '../data/programsPageData';

export type WorkbenchEnrollmentStatus = 'active' | 'waitlisted' | 'referred' | 'paused' | 'exited';

export interface WorkbenchEnrollment {
  enrollmentId: string;
  hasServerId: boolean;
  programId: string;
  programName: string;
  status: WorkbenchEnrollmentStatus;
  stage: string | null;
  enrolledAt: string | null;
}

export interface WorkbenchPerson {
  personId: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  createdAt: string | null;
  notes: string;
  restricted: boolean;
  enrollments: WorkbenchEnrollment[];
}

export interface ServiceLedgerRow {
  personName: string;
  email: string;
  programName: string;
  status: string;
  recordedDate: string;
  note: string;
}

const VALID_STATUSES = new Set<WorkbenchEnrollmentStatus>([
  'active',
  'waitlisted',
  'referred',
  'paused',
  'exited',
]);

function normalizeStatus(raw: unknown): WorkbenchEnrollmentStatus {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : 'active';
  if (s === 'graduated' || s === 'inactive') return 'exited';
  return VALID_STATUSES.has(s as WorkbenchEnrollmentStatus)
    ? (s as WorkbenchEnrollmentStatus)
    : 'active';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

export function readProgramCapacity(program: ProgramsPageProgram): number | null {
  const rec = program as unknown as Record<string, unknown>;
  const direct = rec.capacity;
  if (typeof direct === 'number' && Number.isFinite(direct) && direct > 0) {
    return Math.round(direct);
  }
  const cfg = asRecord(rec.workspace_config);
  const cfgCap = cfg?.capacity;
  if (typeof cfgCap === 'number' && Number.isFinite(cfgCap) && cfgCap > 0) {
    return Math.round(cfgCap);
  }
  return null;
}

export function withProgramCapacityPatch(
  program: ProgramsPageProgram,
  capacity: number | null,
): Record<string, unknown> {
  const rec = program as unknown as Record<string, unknown>;
  const existingConfig = asRecord(rec.workspace_config) ?? {};
  return {
    workspace_config: {
      ...existingConfig,
      capacity: capacity && capacity > 0 ? Math.round(capacity) : null,
    },
  };
}

function parsePeoplePayload(
  raw: unknown,
  programs: readonly ProgramsPageProgram[],
): WorkbenchPerson[] | null {
  const root = asRecord(raw);
  if (!root || !Array.isArray(root.people)) return null;
  const programNames = new Map(programs.map((p) => [p.id, p.name]));

  return root.people.flatMap((entry, index): WorkbenchPerson[] => {
    const row = asRecord(entry);
    if (!row) return [];
    const personId =
      typeof row.id === 'string' && row.id.trim() ? row.id.trim() : `person-${index}`;
    const rawDisplay = typeof row.display_name === 'string' ? row.display_name.trim() : '';
    const rawFirst = typeof row.first_name === 'string' ? row.first_name.trim() : '';
    const rawLast = typeof row.last_name === 'string' ? row.last_name.trim() : '';
    const splitParts = rawDisplay ? rawDisplay.split(/\s+/) : [];
    const firstName = rawFirst || splitParts[0] || 'Participant';
    const lastName = rawLast || (splitParts.length > 1 ? splitParts.slice(1).join(' ') : '');
    const email = typeof row.email === 'string' ? row.email.trim() : '';
    const phone = typeof row.phone === 'string' ? row.phone.trim() : '';
    const displayName =
      rawDisplay || [rawFirst, rawLast].filter(Boolean).join(' ') || email || 'Participant';
    const createdAt = typeof row.created_at === 'string' ? row.created_at : null;
    const notes = typeof row.notes === 'string' ? row.notes : '';
    const restricted = row.restricted === true;

    const rawEnrollments = Array.isArray(row.enrollments) ? row.enrollments : [];
    const enrollments: WorkbenchEnrollment[] = rawEnrollments.flatMap(
      (enr): WorkbenchEnrollment[] => {
        const e = asRecord(enr);
        if (!e) return [];
        const programId = typeof e.program_id === 'string' ? e.program_id.trim() : '';
        if (!programId) return [];
        const serverId = typeof e.id === 'string' && e.id.trim() ? e.id.trim() : '';
        const fallbackName =
          typeof e.program_name === 'string' && e.program_name ? e.program_name : '';
        return [
          {
            enrollmentId: serverId || `${personId}:${programId}`,
            hasServerId: serverId.length > 0,
            programId,
            programName: programNames.get(programId) ?? (fallbackName || 'Program'),
            status: normalizeStatus(e.status),
            stage: typeof e.stage === 'string' ? e.stage : null,
            enrolledAt: typeof e.enrolled_at === 'string' ? e.enrolled_at : createdAt,
          },
        ];
      },
    );

    return [
      {
        personId,
        displayName,
        firstName,
        lastName,
        email,
        phone,
        createdAt,
        notes,
        restricted,
        enrollments,
      },
    ];
  });
}

function mergeFallbackBeneficiaries(
  people: WorkbenchPerson[],
  beneficiaries: readonly Beneficiary[],
  defaultProgramId: string,
  programs: readonly ProgramsPageProgram[],
): WorkbenchPerson[] {
  if (beneficiaries.length === 0 || !defaultProgramId) return people;
  const seenIds = new Set(people.map((p) => p.personId));
  const programName = programs.find((p) => p.id === defaultProgramId)?.name ?? 'Program';
  const extras: WorkbenchPerson[] = [];

  for (const b of beneficiaries) {
    const pid = b.person_id || b.id;
    if (!pid || seenIds.has(pid)) continue;
    seenIds.add(pid);
    const firstName = (b.first_name ?? '').trim() || 'Participant';
    const lastName = (b.last_name ?? '').trim();
    const displayName = [firstName, lastName].filter(Boolean).join(' ');
    const serverEnrollmentId = String(b.enrollment_id || b.id || '');
    extras.push({
      personId: pid,
      displayName,
      firstName,
      lastName,
      email: (b.email ?? '').trim(),
      phone: (b.phone ?? '').trim(),
      createdAt: b.enrollment_date ?? null,
      notes: b.notes ?? '',
      restricted: b.restricted === true,
      enrollments: [
        {
          enrollmentId: serverEnrollmentId || `${pid}:${defaultProgramId}`,
          hasServerId: Boolean(serverEnrollmentId),
          programId: defaultProgramId,
          programName,
          status: normalizeStatus(b.status),
          stage: typeof b.stage === 'string' ? b.stage : null,
          enrolledAt: b.enrollment_date ?? null,
        },
      ],
    });
  }
  return extras.length > 0 ? [...people, ...extras] : people;
}

export function useWorkbenchPeople(
  nonprofitId: string,
  programs: readonly ProgramsPageProgram[],
  beneFiltered?: readonly Beneficiary[],
  selectedProgramId = '',
) {
  const [people, setPeople] = useState<WorkbenchPerson[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const latestRef = useRef({ programs, beneFiltered, selectedProgramId });
  latestRef.current = { programs, beneFiltered, selectedProgramId };

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    const {
      programs: currentPrograms,
      beneFiltered: currentBene,
      selectedProgramId: currentProgramId,
    } = latestRef.current;
    const fallbackList = Array.isArray(currentBene) ? currentBene : [];
    const defaultProg = currentProgramId || currentPrograms[0]?.id || '';
    if (!nonprofitId) {
      setPeople(mergeFallbackBeneficiaries([], fallbackList, defaultProg, currentPrograms));
      setLoading(false);
      setError(null);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void Promise.resolve(programsApi.listPeople(nonprofitId))
      .then((res) => {
        if (cancelled) return;
        if (res?.error) {
          if (fallbackList.length > 0) {
            setPeople(mergeFallbackBeneficiaries([], fallbackList, defaultProg, currentPrograms));
            setError(null);
          } else {
            const errObj = res.error as { message?: string };
            setError(errObj?.message || 'Could not load program participants right now.');
            setPeople([]);
          }
          setLoading(false);
          return;
        }
        const parsed = parsePeoplePayload(res?.data, currentPrograms);
        if (!parsed) {
          if (fallbackList.length > 0) {
            setPeople(mergeFallbackBeneficiaries([], fallbackList, defaultProg, currentPrograms));
            setError(null);
          } else {
            setError('Program participants returned an unreadable response.');
            setPeople([]);
          }
          setLoading(false);
          return;
        }
        setPeople(mergeFallbackBeneficiaries(parsed, fallbackList, defaultProg, currentPrograms));
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load program participants.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [nonprofitId, reloadTick]);

  return { people, setPeople, loading, error, reload };
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildServiceLedgerCsv(rows: readonly ServiceLedgerRow[]): string {
  const header = ['Participant', 'Email', 'Program', 'Status', 'Recorded Date', 'Notes'];
  const lines = [
    header.join(','),
    ...rows.map((row) =>
      [
        escapeCsvCell(row.personName),
        escapeCsvCell(row.email),
        escapeCsvCell(row.programName),
        escapeCsvCell(row.status),
        escapeCsvCell(row.recordedDate),
        escapeCsvCell(row.note),
      ].join(','),
    ),
  ];
  return lines.join('\n');
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const urlApi = globalThis.URL;
  if (!urlApi || typeof urlApi.createObjectURL !== 'function') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const href = urlApi.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  if (typeof urlApi.revokeObjectURL === 'function') {
    urlApi.revokeObjectURL(href);
  }
}
