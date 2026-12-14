import { describe, expect, it } from 'vitest';
import type { OrgArtifact, OrgArtifactSummary } from '@api';
import {
  computeCitationSeal,
  hashCitedText,
  orgArtifactSummaryToPortalItem,
  parseOrgArtifactToLiveDraft,
  sanitizePortalArtifactKind,
  serializeLiveDraftToOrgDoc,
} from './sidePortalArtifactDoc';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

const sampleFinanceDraft: SidePortalLiveDraftPayload = {
  id: 'fin-memo-q3',
  kind: 'donor_brief',
  title: 'Q3 Cash & Restricted Funds Memo',
  subject: 'Q3 Cash Position Review',
  initialBody: 'Operating reserve stands at $142,800 across 3 restricted funds.',
  fallbackBody: 'Operating reserve stands at $142,800 across 3 restricted funds.',
  prompt: 'Draft a Q3 treasurer memo grounded in restricted fund balances.',
  citations: ['Operating Ledger #402', 'Restricted Grant #19'],
  autoStream: false,
  domainLabel: 'Finances',
  accentHex: '#15803d',
  eyebrowLabel: 'Finances Memo',
  bodyLabel: 'Treasurer Memo',
  artifactKind: 'board-memo',
};

describe('sidePortalArtifactDoc', () => {
  it('computes deterministic 32-bit FNV-1a hex hashes and normalizes whitespace', () => {
    const h1 = hashCitedText('Operating reserve stands at $142,800.');
    const h2 = hashCitedText('  Operating   reserve stands at $142,800. \n');
    const h3 = hashCitedText('Operating reserve stands at $199,000.');

    expect(h1).toMatch(/^[0-9a-f]{8}$/);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('sanitizes artifactKind so it is never nonprofit_report', () => {
    expect(sanitizePortalArtifactKind('nonprofit_report')).toBe('funder-report');
    expect(sanitizePortalArtifactKind('  NONPROFIT_REPORT ')).toBe('funder-report');
    expect(sanitizePortalArtifactKind('grant-section')).toBe('grant-section');
    expect(sanitizePortalArtifactKind(undefined, 'stewardship_note')).toBe('stewardship-note');
    expect(sanitizePortalArtifactKind('', 'donor_brief')).toBe('donor-brief');
  });

  it('serializes live drafts to ProseMirror JSON without attrs.reporting and round-trips verified vs edited citation seals', () => {
    const sealedHash = hashCitedText(sampleFinanceDraft.initialBody!);
    const doc = serializeLiveDraftToOrgDoc(sampleFinanceDraft, {
      body: sampleFinanceDraft.initialBody,
      sealedBodyHash: sealedHash,
    });

    expect(doc.type).toBe('doc');
    const attrs = doc.attrs as Record<string, unknown>;
    expect(attrs.reporting).toBeUndefined();
    expect(attrs.portalDraft).toMatchObject({
      id: 'fin-memo-q3',
      domainLabel: 'Finances',
      accentHex: '#15803d',
      artifactKind: 'board-memo',
      sealedBodyHash: sealedHash,
    });

    const verifiedArtifact: OrgArtifact = {
      id: 'art-uuid-1',
      nonprofitId: 'np-1',
      kind: 'board-memo',
      title: sampleFinanceDraft.title,
      lifecycleState: 'in_review',
      visibility: 'internal',
      skillSlug: null,
      templateSlug: null,
      parentArtifactId: null,
      version: 2,
      publishedAt: null,
      createdAt: '2026-11-23T16:00:00.000Z',
      updatedAt: '2026-11-23T16:05:00.000Z',
      doc,
    };

    const parsedVerified = parseOrgArtifactToLiveDraft(verifiedArtifact);
    expect(parsedVerified.orgArtifactId).toBe('art-uuid-1');
    expect(parsedVerified.version).toBe(2);
    expect(parsedVerified.lifecycleState).toBe('in_review');
    expect(parsedVerified.citationSeal).toBe('verified');
    expect(parsedVerified.domainLabel).toBe('Finances');
    expect(parsedVerified.bodyLabel).toBe('Treasurer Memo');
    expect(parsedVerified.citations).toEqual(['Operating Ledger #402', 'Restricted Grant #19']);

    // Simulate user editing a figure after Phil attached citation marks
    const editedDoc = serializeLiveDraftToOrgDoc(sampleFinanceDraft, {
      body: 'Operating reserve stands at $999,999 across 3 restricted funds.',
      sealedBodyHash: sealedHash,
    });
    const parsedEdited = parseOrgArtifactToLiveDraft({
      ...verifiedArtifact,
      doc: editedDoc,
    });
    expect(parsedEdited.citationSeal).toBe('edited_after_citation');
    expect(computeCitationSeal(parsedEdited.initialBody!, parsedEdited.citations, sealedHash)).toBe(
      'edited_after_citation',
    );
  });

  it('marks uncited drafts as uncited and maps OrgArtifactSummary rows to Launcher items', () => {
    const uncitedDoc = serializeLiveDraftToOrgDoc({
      ...sampleFinanceDraft,
      citations: [],
    });
    const parsedUncited = parseOrgArtifactToLiveDraft({
      id: 'art-uuid-2',
      nonprofitId: 'np-1',
      kind: 'grant-section',
      title: 'Project Narrative',
      lifecycleState: 'draft',
      visibility: 'internal',
      skillSlug: null,
      templateSlug: null,
      parentArtifactId: null,
      version: 1,
      publishedAt: null,
      createdAt: null,
      updatedAt: null,
      doc: uncitedDoc,
    });
    expect(parsedUncited.citationSeal).toBe('uncited');

    const summary: OrgArtifactSummary = {
      id: 'art-uuid-3',
      nonprofitId: 'np-1',
      kind: 'grant-section',
      title: 'CDC Community Safety Narrative',
      lifecycleState: 'approved',
      visibility: 'internal',
      skillSlug: null,
      templateSlug: null,
      parentArtifactId: null,
      version: 3,
      publishedAt: null,
      createdAt: '2026-11-23T15:00:00.000Z',
      updatedAt: '2026-11-23T16:30:00.000Z',
    };
    const item = orgArtifactSummaryToPortalItem(summary);
    expect(item.orgArtifactId).toBe('art-uuid-3');
    expect(item.domainLabel).toBe('Grants');
    expect(item.subtitle).toBe('Approved · v3 · Shared Org Draft');
  });
});
