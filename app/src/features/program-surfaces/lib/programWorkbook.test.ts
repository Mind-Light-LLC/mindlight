import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { ProgramSurfaceRecord } from '@api';
import type { ProgramSurfaceModuleV1 } from '@/lib/programSurfaceV1';
import {
  buildProgramWorkbook,
  sanitizeSheetName,
  workbookBlob,
  workbookFileName,
} from './programWorkbook';

const GENERATED_AT = new Date('2026-08-10T18:00:00Z');

function moduleOf(id: string, title: string): ProgramSurfaceModuleV1 {
  return { id, title, type: 'inventory_catalog', layout: 'full', config: {}, visibility: 'staff' };
}

function record(moduleId: string, data: Record<string, unknown>): ProgramSurfaceRecord {
  return {
    id: `r-${moduleId}-${JSON.stringify(data).length}`,
    nonprofit_id: 'n1',
    program_id: 'p1',
    module_id: moduleId,
    module_type: 'inventory_catalog',
    data,
    sort_order: 0,
    created_by: null,
    created_at: '2026-08-09T12:00:00Z',
    updated_at: '2026-08-09T12:00:00Z',
  } as ProgramSurfaceRecord;
}

describe('sanitizeSheetName', () => {
  it('strips forbidden characters, caps at 31, and dedupes with suffixes', () => {
    const taken = new Set<string>();
    expect(sanitizeSheetName('Pantry stock: [live]/2026', taken)).toBe('Pantry stock live 2026');
    expect(sanitizeSheetName('A very long module title that keeps going', taken)).toHaveLength(31);
    expect(sanitizeSheetName('Pantry stock live 2026', taken)).toBe('Pantry stock live 2026 (2)');
    expect(sanitizeSheetName('   ', taken)).toBe('Module');
  });
});

describe('buildProgramWorkbook', () => {
  it('builds Summary, one tab per module, and Outcomes', () => {
    const workbook = buildProgramWorkbook({
      programName: 'Community Food Pantry',
      spinePercent: 57,
      modules: [moduleOf('m1', 'Pantry stock'), moduleOf('m2', 'Distribution shifts')],
      records: [
        record('m1', { item: 'Rice', on_hand: 84 }),
        record('m1', { item: 'Cereal', note: 'low' }),
      ],
      outcomes: [{ metric: 'Households served per week', target: '150', current: '128' }],
      generatedAt: GENERATED_AT,
    });

    expect(workbook.SheetNames).toEqual([
      'Summary',
      'Pantry stock',
      'Distribution shifts',
      'Outcomes',
    ]);

    const summary = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.Summary);
    expect(summary).toContainEqual({ Field: 'Program', Value: 'Community Food Pantry' });
    expect(summary).toContainEqual({ Field: 'Spec complete', Value: '57%' });
    expect(summary).toContainEqual({ Field: 'Records in Pantry stock', Value: 2 });
    expect(summary).toContainEqual({ Field: 'Records in Distribution shifts', Value: 0 });

    const stock = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets['Pantry stock'],
    );
    expect(stock[0]).toMatchObject({ item: 'Rice', on_hand: 84 });
    expect(stock[1]).toMatchObject({ item: 'Cereal', note: 'low' });

    const outcomes = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.Outcomes);
    expect(outcomes).toEqual([
      { Metric: 'Households served per week', Target: '150', Current: '128' },
    ]);
  });

  it('round-trips through xlsx bytes as a readable workbook', () => {
    const workbook = buildProgramWorkbook({
      programName: 'Community Food Pantry',
      spinePercent: 100,
      modules: [moduleOf('m1', 'Pantry stock')],
      records: [record('m1', { item: 'Rice' })],
      outcomes: [],
      generatedAt: GENERATED_AT,
    });
    // jsdom's Blob has no arrayBuffer(), so the round trip re-reads the same
    // bytes workbookBlob wraps; the blob itself just needs to exist and carry
    // the xlsx MIME type.
    expect(workbookBlob(workbook).type).toContain('spreadsheetml');
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const reread = XLSX.read(bytes, { type: 'array' });
    expect(reread.SheetNames).toContain('Pantry stock');
  });
});

describe('workbookFileName', () => {
  it('slugs the program name and stamps the date', () => {
    expect(workbookFileName('Community Food Pantry', GENERATED_AT)).toBe(
      'community-food-pantry-2026-08-10.xlsx',
    );
  });
});
