import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import {
  GRANTS_PORTAL_ACCENT,
  buildAwardAcceptanceDraft,
  buildDeclineFeedbackDraft,
  buildFunderComplianceReportDraft,
  formatUsdCompact,
  launchGrantsSidePortalDraft,
} from './awardsSidePortal';

afterEach(() => {
  document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
});

describe('awardsSidePortal builders and launcher', () => {
  it('formats award dollar amounts cleanly and handles missing amounts', () => {
    expect(formatUsdCompact(75000)).toBe('$75,000');
    expect(formatUsdCompact(0)).toBe('Amount unrecorded');
    expect(formatUsdCompact(null)).toBe('Amount unrecorded');
  });

  it('builds grounded Side Portal payloads with Grants purple accent and valid artifactKind', () => {
    const awardDraft = buildAwardAcceptanceDraft({
      id: 'app-1',
      title: 'Youth Arts Grant',
      funder: 'Irvine Foundation',
      amountLabel: '$75,000',
      restriction: 'Program Restricted',
      reportDueDate: '2026-12-15',
    });
    expect(awardDraft).toMatchObject({
      kind: 'stewardship_note',
      domainLabel: 'Grants',
      accentHex: GRANTS_PORTAL_ACCENT,
      artifactKind: 'grant-section',
      autoStream: true,
    });

    const declineDraft = buildDeclineFeedbackDraft({
      id: 'app-2',
      title: 'Regional Mobility Fund',
      funder: 'Bay Trust',
      decisionDate: '2026-10-28',
      feedbackNote: 'Strengthen rural outcome metrics',
      nextCycleDate: '2027-04-01',
    });
    expect(declineDraft).toMatchObject({
      kind: 'stewardship_note',
      domainLabel: 'Grants',
      accentHex: '#9b59b6',
      artifactKind: 'grant-section',
    });
    expect(declineDraft.citations).toContain('Next-cycle target date: 2027-04-01');

    const reportDraft = buildFunderComplianceReportDraft({
      id: 'app-1',
      title: 'Youth Arts Grant',
      funder: 'Irvine Foundation',
      amountLabel: '$75,000',
      dueLabel: 'Due 2026-12-15',
      statusLabel: 'In Progress',
    });
    expect(reportDraft).toMatchObject({
      kind: 'stewardship_note',
      domainLabel: 'Grants',
      accentHex: '#9b59b6',
      bodyLabel: 'Funder Compliance Report',
      artifactKind: 'funder-report',
    });
  });

  it('dispatches openSidePortal and closes popup only when workbench slot is absent', () => {
    const events: OpenSidePortalDetail[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent<OpenSidePortalDetail>).detail);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, listener);

    const payload = buildAwardAcceptanceDraft({
      id: 'app-9',
      title: 'Safety Net Award',
      funder: 'CA Fund',
      amountLabel: '$50,000',
      restriction: 'Unrestricted',
      reportDueDate: null,
    });

    const closeWhenAbsent = vi.fn();
    launchGrantsSidePortalDraft(payload, closeWhenAbsent);
    expect(closeWhenAbsent).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ action: 'open', tab: 'live_draft', liveDraft: payload });

    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closeWhenDocked = vi.fn();
    launchGrantsSidePortalDraft(payload, closeWhenDocked);
    expect(closeWhenDocked).not.toHaveBeenCalled();

    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
  });

  it('leaves an unrecorded restriction out of the acceptance email instead of guessing', () => {
    const draft = buildAwardAcceptanceDraft({
      id: 'a-9',
      title: 'Arts Access Grant',
      funder: 'Kenneth Rainin',
      amountLabel: '$10,000',
      restriction: null,
      reportDueDate: null,
    });
    expect(draft.fallbackBody).toContain('grant support ($10,000).');
    expect(draft.fallbackBody).not.toMatch(/restricted/i);
    expect(draft.prompt).toContain('restriction not recorded, so do not state one');
  });
});
