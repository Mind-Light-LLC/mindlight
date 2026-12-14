import { useQuery } from '@tanstack/react-query';
import { programFieldChannelsApi, programsApi } from '@api';
import type { FieldPhone, FieldProgram } from './philPageAccessModel';

export interface PhilFieldLines {
  programs: FieldProgram[];
  phonesByProgram: Map<string, FieldPhone[]>;
}

/**
 * Each program and the crew phones enrolled on its field line, read only while
 * the Access tab shows Field crew and volunteers. `@api` lists enrollments per
 * program, so this walks the org's programs (the same read
 * `@features/field-reports` sums). Any failed read fails the whole answer, so a
 * program never shows "Not set up" because its read broke (DR-006).
 */
export async function readPhilFieldLines(nonprofitId: string): Promise<PhilFieldLines> {
  const listed = await programsApi.list(nonprofitId);
  if (listed.error) throw new Error('Programs did not load.');
  const rows = (listed.data?.programs ?? []) as ReadonlyArray<Partial<FieldProgram>>;
  const programs = rows.filter((row): row is FieldProgram => typeof row.id === 'string');
  const lists = await Promise.all(programs.map((p) => programFieldChannelsApi.list(p.id)));
  if (lists.some((res) => res.error)) throw new Error('Field lines did not load.');
  const phonesByProgram = new Map<string, FieldPhone[]>();
  programs.forEach((program, index) => {
    phonesByProgram.set(
      program.id,
      (lists[index]?.data ?? []).map((row) => ({ active: row.active === true })),
    );
  });
  return { programs, phonesByProgram };
}

export function usePhilFieldLines(nonprofitId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['workspace', nonprofitId, 'philFieldLines', 'philPage'],
    queryFn: () => readPhilFieldLines(nonprofitId),
    enabled: Boolean(nonprofitId) && enabled,
    retry: false,
  });
}
