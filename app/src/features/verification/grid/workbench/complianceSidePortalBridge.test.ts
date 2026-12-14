import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import {
  buildComplianceCardBriefDraft,
  openComplianceSidePortalDraft,
  triggerCsvDownload,
} from './complianceSidePortalBridge';

describe('complianceSidePortalBridge', () => {
  afterEach(() => {
    document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
    vi.restoreAllMocks();
  });

  it('dispatches live_draft with Compliance domainLabel and #0f766e accent and closes popup when no inline slot exists', () => {
    const received: OpenSidePortalDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<OpenSidePortalDetail>).detail);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
    const closePopup = vi.fn();

    const draft = buildComplianceCardBriefDraft('obligations', 'Obligations', 'Harbor Civic Arts');
    const enriched = openComplianceSidePortalDraft(draft, closePopup);

    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, listener);

    expect(enriched.domainLabel).toBe('Compliance');
    expect(enriched.accentHex).toBe('#0f766e');
    expect(enriched.artifactKind).toBe('compliance-packet');
    expect(enriched.bodyLabel).toBe('Obligations Compliance Brief');
    expect(closePopup).toHaveBeenCalledTimes(1);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      action: 'open',
      tab: 'live_draft',
      liveDraft: {
        id: 'compliance-brief-obligations',
        kind: 'donor_brief',
        domainLabel: 'Compliance',
        accentHex: '#0f766e',
      },
    });
  });

  it('keeps popup open when #ml-side-portal-card-workbench-slot is mounted in the DOM', () => {
    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closePopup = vi.fn();
    const draft = buildComplianceCardBriefDraft('verification', 'Verification');
    openComplianceSidePortalDraft(draft, closePopup);

    expect(closePopup).not.toHaveBeenCalled();
  });

  it('formats CSV cells safely with RFC-4180 quoting and formula-prefix neutralization', () => {
    const createObjectUrlSpy = vi.fn(() => 'blob:compliance-log');
    const revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const csv = triggerCsvDownload('compliance-log.csv', [
      ['Item', 'Status', 'Notes'],
      ['Conflict of Interest, Part VI', 'Verified', '=SUM(A1:A2)'],
      ['Whistleblower "Safe Harbor"', 'Pending', 'Line 1\nLine 2'],
    ]);

    expect(csv).toContain('"Conflict of Interest, Part VI",Verified,\'=SUM(A1:A2)');
    expect(csv).toContain('"Whistleblower ""Safe Harbor""",Pending,"Line 1\nLine 2"');
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:compliance-log');
  });
});
