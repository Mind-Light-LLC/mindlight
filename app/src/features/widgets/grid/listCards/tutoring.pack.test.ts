import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '@lib/workspaceVisualIdentity';
import { cardCatalog, defaultLayout } from '../cardLayout';
import { cardSize } from '../cardSizes';
import { viewerScopeAllows, type CardViewer } from '../cardVisibility';
import { CARD_KEY_PATTERN } from '../gridTypes';
import rawTutoringJson from './blueprints/tutoring-matches.json';
import { getWorkspaceBlueprintById } from './blueprints';
import {
  buildSuggestMatchPrompt,
  canViewMinorFullNames,
  computeWaitingDays,
  mapReadingGrowthCard,
  mapSessionsTermCard,
  mapTutorHoursCard,
  mapTutoringCard,
  mapWaitingStudentsCard,
  projectStudentPopupRows,
  SESSIONS_TERM_SLOTS,
} from './models/tutoringModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { stripToStructure } from './stripToStructure';

const STAFF_VIEWER: CardViewer = { tier: 4, role: 'staff' };
const VOLUNTEER_VIEWER: CardViewer = { tier: 5, role: 'volunteer' };
const INTERN_VIEWER: CardViewer = { tier: 6, role: 'intern' };
const FIXED_NOW = new Date('2026-12-11T12:00:00Z');

const blueprint = parseBlueprint(rawTutoringJson);

describe('tutoring-matches blueprint pack', () => {
  it('parses via parseBlueprint and auto-registers in blueprints/index.ts', () => {
    expect(blueprint.id).toBe('tutoring-matches');
    expect(getWorkspaceBlueprintById('tutoring-matches')?.id).toBe('tutoring-matches');
    expect(WORKSPACE_ICON_OPTIONS.some((o) => o.id === blueprint.workspace.iconId)).toBe(true);
    expect(WORKSPACE_COLOR_OPTIONS.some((o) => o.id === blueprint.workspace.colorId)).toBe(true);
    expect(blueprint.workspace.iconId).toBe('school');
    expect(blueprint.workspace.colorId).toBe('team');
    expect(blueprint.cards).toHaveLength(5);
    for (const card of blueprint.cards) {
      expect(CARD_KEY_PATTERN.test(card.key)).toBe(true);
    }
  });

  it('produces the exact 5-card grid layout including 3x2 sessions card', () => {
    const plan = packToPlan(blueprint);
    const catalog = cardCatalog(
      'programs',
      blueprint.cards.map((c) => ({
        key: c.key,
        title: c.title,
        page: 'programs',
        group: c.group,
        hasSummaryFace: c.hasSummaryFace,
        fixed: false,
        minSize: cardSize(1, 1),
        maxSize: cardSize(4, 3),
        defaultSize: cardSize(c.grid.cols, c.grid.rows),
        presets: [cardSize(c.grid.cols, c.grid.rows)],
      })),
    );
    const layout = defaultLayout(plan.seeds, catalog);
    expect(layout.map((item) => [item.key, item.colSpan, item.rowSpan])).toEqual([
      ['waiting', 2, 2],
      ['reading-growth', 1, 2],
      ['tutor-hours', 1, 2],
      ['sessions', 3, 2],
      ['consent', 1, 2],
    ]);
  });

  it('satisfies sessions, rings, hours, and waiting numeric invariants', () => {
    const sessionsCard = blueprint.cards.find((c) => c.key === 'sessions')!;
    const sessionsRows = sessionsCard.rows ?? [];
    const activeWeeks = sessionsRows.filter((r) => r.ahead !== true);
    const aheadWeeks = sessionsRows.filter((r) => r.ahead === true);
    expect(activeWeeks).toHaveLength(10);
    expect(aheadWeeks).toHaveLength(1);
    const heldSum = activeWeeks.reduce((acc, r) => acc + Number(r.held), 0);
    const missedSum = activeWeeks.reduce((acc, r) => acc + Number(r.missed), 0);
    expect(heldSum).toBe(1987);
    expect(missedSum).toBe(197);
    expect(heldSum + missedSum).toBe(2184);
    expect(Math.round((missedSum / (heldSum + missedSum)) * 100)).toBe(9);
    const maxMissedWeek = activeWeeks.reduce((best, r) =>
      Number(r.missed) > Number(best.missed) ? r : best,
    );
    expect(maxMissedWeek.week).toBe('Nov 23');

    const sessionsModel = mapSessionsTermCard(sessionsCard);
    expect(sessionsModel.markModel.mark).toBe('bars');
    if (sessionsModel.markModel.mark === 'bars') {
      expect(sessionsModel.markModel.bars.cols).toHaveLength(10);
      expect(sessionsModel.markModel.bars.slots).toBe(SESSIONS_TERM_SLOTS);
      expect(sessionsModel.markModel.legend).toEqual([
        { label: 'Held', value: '1,987', swatch: 'k0' },
        { label: 'Missed', value: '197', swatch: 'k1' },
        { label: 'Week of Dec 14, still ahead', swatch: 'future' },
      ]);
    }

    const ringsCard = blueprint.cards.find((c) => c.key === 'reading-growth')!;
    expect(Math.round((87 / 142) * 100)).toBe(61);
    expect(Math.round((31 / 142) * 100)).toBe(22);
    expect(Math.round((136 / 142) * 100)).toBe(96);
    const ringsModel = mapReadingGrowthCard(ringsCard);
    expect(ringsModel.markModel.mark).toBe('rings');
    if (ringsModel.markModel.mark === 'rings') {
      expect(ringsModel.markModel.rings).toHaveLength(3);
      expect(ringsModel.markModel.pace).toBeUndefined();
      expect(ringsModel.markModel.paceRow).toBeUndefined();
    }

    const hoursCard = blueprint.cards.find((c) => c.key === 'tutor-hours')!;
    const hoursModel = mapTutorHoursCard(hoursCard);
    expect(hoursModel.markModel.mark).toBe('area');
    if (hoursModel.markModel.mark === 'area') {
      expect(hoursModel.markModel.points).toHaveLength(9);
      expect(hoursModel.markModel.points.reduce((a, b) => a + b, 0)).toBe(507);
    }
    expect(new Date('2026-12-04T00:00:00Z').getUTCDay()).toBe(5);
    expect(new Date('2026-12-11T00:00:00Z').getUTCDay()).toBe(5);

    const studentsList = blueprint.lists.find((l) => l.key === 'students')!;
    expect(studentsList.rowCount).toBe(159);
    const waitingCard = blueprint.cards.find((c) => c.key === 'waiting')!;
    expect(waitingCard.rows).toHaveLength(6);
    expect((waitingCard.rows ?? []).filter((r) => r.overTwoWeeks === true)).toHaveLength(5);
    const lockedFields = blueprint.lists.flatMap((l) => l.fields.filter((f) => f.lockLabel));
    expect(lockedFields).toHaveLength(1);
    expect(lockedFields[0]?.key).toBe('full_name');
    expect(lockedFields[0]?.lockLabel).toBe(waitingCard.lockPill);
  });

  it('uses injected now to compute waiting days and preserves 3-way tie order at 15 days', () => {
    expect(computeWaitingDays('2026-11-26', FIXED_NOW)).toBe(15);
    const waitingCard = blueprint.cards.find((c) => c.key === 'waiting')!;
    const datedCard = {
      ...waitingCard,
      rows: [
        { id: 'stu-1', student: 'J.M.', grade: 'Grade 3', waiting_since: '2026-11-22' },
        { id: 'stu-2', student: 'A.R.', grade: 'Grade 2', waiting_since: '2026-11-25' },
        { id: 'stu-3', student: 'T.N.', grade: 'Grade 4', waiting_since: '2026-11-26' },
        { id: 'stu-4', student: 'D.S.', grade: 'Grade 1', waiting_since: '2026-11-26' },
        { id: 'stu-5', student: 'M.P.', grade: 'Grade 5', waiting_since: '2026-11-26' },
        { id: 'stu-6', student: 'K.L.', grade: 'Grade 3', waiting_since: '2026-12-02' },
      ],
    };

    const model = mapWaitingStudentsCard(datedCard, { now: FIXED_NOW, viewer: STAFF_VIEWER });
    expect(model.markModel.mark).toBe('table');
    if (model.markModel.mark === 'table') {
      expect(model.markModel.rows.map((r) => r.cells[0])).toEqual([
        'J.M.',
        'A.R.',
        'T.N.',
        'D.S.',
        'M.P.',
        'K.L.',
      ]);
      expect(model.markModel.rows.map((r) => r.cells[2])).toEqual([
        { kind: 'warn', text: '19 days' },
        { kind: 'warn', text: '16 days' },
        { kind: 'warn', text: '15 days' },
        { kind: 'warn', text: '15 days' },
        { kind: 'warn', text: '15 days' },
        '9 days',
      ]);
    }
  });

  it('enforces minors privacy via viewerScopeAllows(staff_and_up, viewer)', () => {
    expect(viewerScopeAllows('staff_and_up', STAFF_VIEWER)).toBe(true);
    expect(viewerScopeAllows('staff_and_up', VOLUNTEER_VIEWER)).toBe(false);
    expect(viewerScopeAllows('staff_and_up', INTERN_VIEWER)).toBe(false);
    expect(canViewMinorFullNames(STAFF_VIEWER)).toBe(true);
    expect(canViewMinorFullNames(VOLUNTEER_VIEWER)).toBe(false);
    expect(canViewMinorFullNames(undefined)).toBe(false);

    const waitingCard = blueprint.cards.find((c) => c.key === 'waiting')!;
    const rowsWithFullNames = [
      {
        id: 'stu-1',
        student: 'J.M.',
        full_name: 'Jordan Morales',
        grade: 'Grade 3',
        waitingDays: 19,
        overTwoWeeks: true,
      },
    ];
    const sensitiveCard = { ...waitingCard, rows: rowsWithFullNames };

    const volunteerModel = mapWaitingStudentsCard(sensitiveCard, { viewer: VOLUNTEER_VIEWER });
    expect(JSON.stringify(volunteerModel)).not.toContain('Jordan Morales');
    if (volunteerModel.markModel.mark === 'table') {
      expect(volunteerModel.markModel.columns).toEqual(['Student', 'Grade', 'Waiting']);
      expect(volunteerModel.markModel.rows[0]?.cells).toHaveLength(3);
    }

    const staffModel = mapWaitingStudentsCard(sensitiveCard, { viewer: STAFF_VIEWER });
    expect(JSON.stringify(staffModel)).not.toContain('Jordan Morales');
    if (staffModel.markModel.mark === 'table') {
      expect(staffModel.markModel.columns).toEqual(['Student', 'Grade', 'Waiting', 'Action']);
      expect(staffModel.markModel.rows[0]?.cells[3]).toEqual({
        kind: 'action',
        label: 'Suggest a match',
        actionId: 'suggest-match:stu-1:J.M.',
        ariaLabel: 'Suggest a match for J.M.',
      });
    }

    const volunteerPopup = projectStudentPopupRows(rowsWithFullNames, { viewer: VOLUNTEER_VIEWER });
    expect(volunteerPopup[0]?.fullName).toBeUndefined();
    const staffPopup = projectStudentPopupRows(rowsWithFullNames, { viewer: STAFF_VIEWER });
    expect(staffPopup[0]?.fullName).toBe('Jordan Morales');

    const prompt = buildSuggestMatchPrompt('stu-1', 'J.M.');
    expect(prompt).toContain('stu-1');
    expect(prompt).toContain('J.M.');
    expect(prompt).not.toContain('Jordan Morales');
  });

  it('contains zero em dashes or en dashes across blueprint and mapped models', () => {
    const rawSerialized = JSON.stringify(rawTutoringJson);
    expect(rawSerialized).not.toMatch(/[\u2013\u2014]/);

    for (const card of blueprint.cards) {
      const model = mapTutoringCard(card, blueprint, { now: FIXED_NOW, viewer: STAFF_VIEWER });
      expect(JSON.stringify(model)).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('strips sample rows, counts, and org details via stripToStructure without leaks', () => {
    const stripped = stripToStructure(blueprint);
    const serialized = JSON.stringify(stripped);
    expect(stripped.org).toBeUndefined();
    for (const list of stripped.lists) {
      expect(list.rowCount).toBeUndefined();
    }
    for (const card of stripped.cards) {
      expect(card.rows).toBeUndefined();
      expect(card.headline).toBeUndefined();
      expect(card.sub).toBeUndefined();
      expect(card.footnote).toBeUndefined();
      expect(card.pill).toBeUndefined();
      expect(card.legend).toBeUndefined();
      expect(card.axis).toBeUndefined();
    }
    expect(serialized).not.toContain('Bright Path Tutoring');
    expect(serialized).not.toContain('J.M.');
    expect(serialized).not.toContain('2,184 sessions');
    expect(serialized).not.toContain('507 hrs');
    expect(
      stripped.lists.find((l) => l.key === 'students')?.fields.find((f) => f.key === 'full_name')
        ?.lockLabel,
    ).toBe('Full names: program staff only');
  });
});
