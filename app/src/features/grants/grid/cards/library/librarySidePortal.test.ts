import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditEvent } from '@api';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import {
  GRANTS_LIBRARY_ACCENT,
  buildAuditEventsCsv,
  buildGovernanceAttestationDraft,
  buildGrantReadinessDraft,
  buildTailoredBoilerplateDraft,
  downloadCsvFile,
  launchLibrarySidePortalDraft,
} from './librarySidePortal';

afterEach(() => {
  document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
  vi.restoreAllMocks();
});

describe('librarySidePortal builders and CSV export', () => {
  it('builds tailored boilerplate, readiness, and governance attestation payloads with donor_brief and grant-section', () => {
    const boilerplate = buildTailoredBoilerplateDraft({
      id: 'ans-1',
      label: 'Mission and Equity Statement',
      text: 'We serve low-income families across Alameda County.',
      category: 'Mission',
      sourceTag: 'FY26 Approved Narrative',
    });
    expect(boilerplate).toMatchObject({
      kind: 'donor_brief',
      domainLabel: 'Grants',
      accentHex: GRANTS_LIBRARY_ACCENT,
      bodyLabel: 'Tailored Grant Answer',
      artifactKind: 'grant-section',
      autoStream: true,
    });

    const readiness = buildGrantReadinessDraft({
      nonprofitId: 'np-1',
      checkedLabels: ['501(c)(3) determination letter verified'],
      uncheckedLabels: ['Board list and affiliations attached'],
      standingRuleNote: 'Require CFO review above $100K',
      activePlaybookLabel: 'Community Nonprofits Guide · v2',
    });
    expect(readiness).toMatchObject({
      kind: 'donor_brief',
      domainLabel: 'Grants',
      accentHex: '#9b59b6',
      artifactKind: 'grant-section',
    });
    expect(readiness.citations).toContain(
      'Standing organization rule: Require CFO review above $100K',
    );

    const events: AuditEvent[] = [
      {
        id: 'ev-101',
        applicationId: 'app-1',
        eventType: 'approval',
        summary: 'Executive Director approved package.',
        actorId: 'u-12345678',
        detail: null,
        orderIndex: 0,
        createdAt: '2026-11-10T10:00:00Z',
      },
    ];
    const applications: EnrichedApplicationRow[] = [
      {
        id: 'app-1',
        status: 'submitted',
        grant_opportunity: {
          title: 'Alameda Housing Grant',
          funder_name: 'County Fund',
          deadline: null,
        },
      } as EnrichedApplicationRow,
    ];

    const attestation = buildGovernanceAttestationDraft({
      nonprofitId: 'np-1',
      filterLabel: 'Approvals',
      events,
      applications,
    });
    expect(attestation).toMatchObject({
      kind: 'donor_brief',
      domainLabel: 'Grants',
      accentHex: '#9b59b6',
      artifactKind: 'grant-section',
    });
  });

  it('escapes quotes and spreadsheet formulas in CSV output and triggers download safely', () => {
    const events: AuditEvent[] = [
      {
        id: 'ev-1',
        applicationId: 'app-1',
        eventType: 'export',
        summary: '=SUM(1,2) "locked" submission',
        actorId: null,
        detail: null,
        orderIndex: 0,
        createdAt: '2026-11-12T00:00:00Z',
      },
    ];
    const csv = buildAuditEventsCsv(events, []);
    expect(csv).toContain('event_id,created_at,event_type,application,actor_id,summary');
    expect(csv).toContain(`"'=SUM(1,2) ""locked"" submission"`);

    const createUrl = vi.fn(() => 'blob:mock-audit-csv');
    const revokeUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createUrl, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrl, configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    expect(downloadCsvFile('audit.csv', csv)).toBe(true);
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrl).toHaveBeenCalledWith('blob:mock-audit-csv');
  });

  it('launches Side Portal and respects ml-side-portal-card-workbench-slot', () => {
    const events: OpenSidePortalDetail[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent<OpenSidePortalDetail>).detail);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, listener);

    const payload = buildTailoredBoilerplateDraft({
      id: 'ans-2',
      label: 'Evaluation Plan',
      text: 'Quarterly cohort tracking.',
      category: 'Evaluation',
      sourceTag: 'Annual Report',
    });

    const closeFree = vi.fn();
    launchLibrarySidePortalDraft(payload, closeFree);
    expect(closeFree).toHaveBeenCalledTimes(1);

    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closeDocked = vi.fn();
    launchLibrarySidePortalDraft(payload, closeDocked);
    expect(closeDocked).not.toHaveBeenCalled();

    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
  });
});
