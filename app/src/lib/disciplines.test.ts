import { describe, expect, it } from 'vitest';
import { TRAIL_LANE_ORDER } from '@features/trail';
import {
  DEFAULT_FOLDER_ID,
  DISCIPLINES,
  DISCIPLINE_ACCENT,
  DISCIPLINE_FOLDERS,
  DISCIPLINE_LABEL,
  classifyDiscipline,
  classifyFolder,
  formatFolderPath,
  isDiscipline,
} from './disciplines';

/**
 * The discipline taxonomy is the workspace Library's auto-filing engine. These
 * tests pin the deterministic classifier and assert the Trail swim-lanes stay a
 * SUBSET of it: the Library files into more drawers than the Trail draws lanes
 * (Donors and Events are Library-only), but a lane may never name a discipline
 * that does not exist.
 */

describe('disciplines taxonomy', () => {
  it('contains every Trail swim-lane (lanes are a subset of disciplines)', () => {
    for (const lane of TRAIL_LANE_ORDER) {
      expect([...DISCIPLINES]).toContain(lane);
    }
  });

  it('keeps the shared lane names in their Trail order', () => {
    const shared = DISCIPLINES.filter((d) => (TRAIL_LANE_ORDER as readonly string[]).includes(d));
    expect(shared).toEqual([...TRAIL_LANE_ORDER]);
  });

  it('labels every discipline', () => {
    for (const d of DISCIPLINES) expect(DISCIPLINE_LABEL[d]).toBeTruthy();
  });

  it('has an accent color for every discipline', () => {
    for (const d of DISCIPLINES) expect(DISCIPLINE_ACCENT[d]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('isDiscipline guards the closed set', () => {
    expect(isDiscipline('finances')).toBe(true);
    expect(isDiscipline('marketing')).toBe(false);
    expect(isDiscipline(null)).toBe(false);
  });
});

describe('classifyDiscipline', () => {
  it('an explicit valid choice wins over every inference', () => {
    expect(classifyDiscipline({ explicit: 'finances', artifactType: 'grant_proposal' })).toBe(
      'finances',
    );
  });

  it('ignores an invalid explicit value and falls through', () => {
    expect(classifyDiscipline({ explicit: 'nonsense', artifactType: 'budget' })).toBe('finances');
  });

  it('maps program-artifact types to their discipline', () => {
    expect(classifyDiscipline({ artifactType: 'grant_proposal' })).toBe('development');
    expect(classifyDiscipline({ artifactType: 'budget' })).toBe('finances');
    expect(classifyDiscipline({ artifactType: 'impact_report' })).toBe('programs');
  });

  it('maps the producing Phil assistant to a discipline', () => {
    expect(classifyDiscipline({ assistantKey: 'grants' })).toBe('development');
    expect(classifyDiscipline({ assistantKey: 'financial' })).toBe('finances');
    expect(classifyDiscipline({ assistantKey: 'programs' })).toBe('programs');
  });

  it('falls back to domain tags when nothing stronger is present', () => {
    expect(classifyDiscipline({ domainTags: ['grants'] })).toBe('development');
  });

  it('prefers artifact type, then assistant, then tags', () => {
    expect(
      classifyDiscipline({
        artifactType: 'budget',
        assistantKey: 'grants',
        domainTags: ['programs'],
      }),
    ).toBe('finances');
    expect(classifyDiscipline({ assistantKey: 'programs', domainTags: ['grants'] })).toBe(
      'programs',
    );
  });

  it('returns null when nothing is conclusive (leave it unfiled)', () => {
    expect(classifyDiscipline({})).toBeNull();
    expect(classifyDiscipline({ artifactType: 'board_report', domainTags: ['team'] })).toBeNull();
  });

  it('files the Library-only disciplines from their own signals', () => {
    expect(classifyDiscipline({ artifactType: 'donor_update' })).toBe('donors');
    expect(classifyDiscipline({ assistantKey: 'donors' })).toBe('donors');
    // 'events' used to be deliberately ambiguous; it is now a discipline of its own.
    expect(classifyDiscipline({ domainTags: ['events'] })).toBe('events');
  });
});

describe('discipline folders', () => {
  it('every discipline has the general catch-all folder', () => {
    for (const d of DISCIPLINES) {
      expect(DISCIPLINE_FOLDERS[d].some((f) => f.id === DEFAULT_FOLDER_ID)).toBe(true);
    }
  });

  it('folder ids are unique within each discipline', () => {
    for (const d of DISCIPLINES) {
      const ids = DISCIPLINE_FOLDERS[d].map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('classifyFolder', () => {
  it('files an artifact type directly into its specific folder', () => {
    expect(classifyFolder({ artifactType: 'grant_proposal' })).toEqual({
      discipline: 'development',
      folder: 'grant-proposals',
      folderLabel: 'Grant proposals',
    });
    expect(classifyFolder({ artifactType: 'budget' })).toMatchObject({
      discipline: 'finances',
      folder: 'budgets',
    });
    expect(classifyFolder({ artifactType: 'impact_report' })).toMatchObject({
      discipline: 'programs',
      folder: 'impact',
    });
    expect(classifyFolder({ artifactType: 'marketing_material' })).toMatchObject({
      discipline: 'development',
      folder: 'marketing-materials',
    });
    expect(classifyFolder({ artifactType: 'beneficiary_roster' })).toMatchObject({
      discipline: 'programs',
      folder: 'beneficiaries',
    });
  });

  it('maps every known artifact type to a real, specific folder (no dangling target)', () => {
    const types = [
      'grant_proposal',
      'grant_report',
      'donor_update',
      'campaign_copy',
      'partner_mou',
      'marketing_material',
      'budget',
      'program_page',
      'theory_of_change',
      'delivery_plan',
      'beneficiary_roster',
      'outcomes_scorecard',
      'me_plan',
      'impact_report',
    ];
    for (const t of types) {
      const path = classifyFolder({ artifactType: t });
      expect(path).not.toBeNull();
      if (!path) continue;
      expect(DISCIPLINE_FOLDERS[path.discipline].some((f) => f.id === path.folder)).toBe(true);
      expect(path.folder).not.toBe(DEFAULT_FOLDER_ID);
    }
  });

  it('falls back to the discipline general folder when only the assistant is known', () => {
    expect(classifyFolder({ assistantKey: 'grants' })).toMatchObject({
      discipline: 'development',
      folder: DEFAULT_FOLDER_ID,
    });
  });

  it('an explicit discipline overrides the artifact type, folder becomes general', () => {
    expect(classifyFolder({ explicit: 'finances', artifactType: 'grant_proposal' })).toMatchObject({
      discipline: 'finances',
      folder: DEFAULT_FOLDER_ID,
    });
  });

  it('an explicit valid folder wins over the artifact-type folder', () => {
    expect(
      classifyFolder({ artifactType: 'grant_proposal', explicitFolder: 'campaigns' }),
    ).toMatchObject({ discipline: 'development', folder: 'campaigns' });
  });

  it('an explicit folder that is not in the discipline is ignored', () => {
    expect(
      classifyFolder({ artifactType: 'grant_proposal', explicitFolder: 'budgets' }),
    ).toMatchObject({ folder: 'grant-proposals' });
  });

  it('returns null when no discipline can be determined', () => {
    expect(classifyFolder({})).toBeNull();
    expect(classifyFolder({ artifactType: 'board_report' })).toBeNull();
  });

  it('formats a folder path for display', () => {
    expect(
      formatFolderPath({
        discipline: 'development',
        folder: 'grant-proposals',
        folderLabel: 'Grant proposals',
      }),
    ).toBe('Development / Grant proposals');
  });
});
