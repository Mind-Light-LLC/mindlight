import { describe, expect, it } from 'vitest';
import {
  SIDE_PORTAL_SETUP_CATALOG,
  buildSidePortalSetupPreview,
  cleanPortalDisplayTitle,
  defaultSetupValues,
  extractSidePortalArtifacts,
  extractSidePortalRunLogs,
  liveDraftToArtifactItem,
  normalizeSidePortalOmniInput,
} from './sidePortalModel';

describe('sidePortalModel', () => {
  describe('normalizeSidePortalOmniInput', () => {
    it('normalizes bare domains and explicit https URLs to url targets', () => {
      expect(normalizeSidePortalOmniInput('grants.gov/search-results-detail/358104')).toEqual({
        kind: 'url',
        url: 'https://grants.gov/search-results-detail/358104',
      });
      expect(normalizeSidePortalOmniInput('https://mindlight.studio/events/spring-fair')).toEqual({
        kind: 'url',
        url: 'https://mindlight.studio/events/spring-fair',
      });
    });

    it('treats plain phrases and unsafe schemes as search queries', () => {
      expect(normalizeSidePortalOmniInput('NIOSH agricultural safety')).toEqual({
        kind: 'search',
        query: 'NIOSH agricultural safety',
      });
      expect(normalizeSidePortalOmniInput('javascript:alert(1)')).toEqual({
        kind: 'search',
        query: 'javascript:alert(1)',
      });
      expect(normalizeSidePortalOmniInput('data:text/html,<h1>x</h1>')).toEqual({
        kind: 'search',
        query: 'data:text/html,<h1>x</h1>',
      });
    });
  });

  describe('cleanPortalDisplayTitle', () => {
    it('decodes literal HTML entities and replaces em dashes cleanly', () => {
      expect(
        cleanPortalDisplayTitle(
          'Drug-Free Communities (DFC) Support Program &ndash; NEW &amp; Year 1 \u2014 Open',
        ),
      ).toBe('Drug-Free Communities (DFC) Support Program - NEW & Year 1 - Open');
    });
  });

  describe('extractSidePortalArtifacts', () => {
    it('extracts structured message artifacts and response cards across conversations', () => {
      const conversations = [
        {
          id: 'conv-1',
          title: 'Grants and Goals',
          updatedAt: '2026-11-23T16:00:00.000Z',
          messages: [
            { role: 'user', content: 'Find youth grants and set a Q1 goal' },
            {
              id: 'msg-1',
              role: 'assistant',
              content: 'Here are two grants and your Q1 goal draft.',
              goalDraft: {
                version: 1,
                name: 'Q1 Grant Revenue Goal',
                goalType: 'grants_and_gifts',
                targetAmount: 350000,
                currentAmount: 142800,
                targetDate: '2027-03-31',
              },
              eventDraft: {
                title: 'Spring Family & Farm Safety Fair',
                date: '2026-12-12',
                location: 'Harbor Pavilion',
              },
              cards: [
                {
                  id: 'card-dfc',
                  kind: 'grant_opportunity',
                  title: 'Drug-Free Communities (DFC) Support Program &ndash; NEW (Year 1)',
                  subtitle: 'CDC NCIPC',
                },
              ],
              citations: [{ label: 'FY25 Form 990' }, { label: 'Fall Family Survey' }],
            },
          ],
        },
      ];

      const items = extractSidePortalArtifacts(conversations);
      expect(items.length).toBe(3);
      expect(items.map((item) => item.title)).toEqual([
        'Q1 Grant Revenue Goal',
        'Spring Family & Farm Safety Fair',
        'Drug-Free Communities (DFC) Support Program - NEW (Year 1)',
      ]);
      expect(items[0]?.setupKind).toBe('goal');
      expect(items[1]?.setupKind).toBe('event');
      expect(items[2]?.citations).toEqual(['FY25 Form 990', 'Fall Family Survey']);
    });

    it('extracts stewardship_draft and donor_brief draftAction items into Donor Note and Donor Brief artifacts', () => {
      const items = extractSidePortalArtifacts([
        {
          id: 'conv-donors',
          title: 'Stewardship Thread',
          updatedAt: '2026-11-23T18:00:00.000Z',
          messages: [
            {
              id: 'msg-d1',
              role: 'assistant',
              content: 'Prepared note.',
              draftAction: {
                kind: 'stewardship_draft',
                donorName: 'Elena Morales',
                subject: 'Thank you Elena',
              },
              citations: ['Gift #101'],
            },
            {
              id: 'msg-d2',
              role: 'assistant',
              content: 'Prepared brief.',
              draftAction: {
                kind: 'donor_brief',
                donorName: 'Marcus Chen',
              },
              citations: ['Donor Ledger'],
            },
          ],
        },
      ]);

      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({
        domainLabel: 'Donor Brief',
        accentHex: '#e11d48',
        setupKind: 'donor_email',
        title: 'Donor Brief: Marcus Chen',
      });
      expect(items[1]).toMatchObject({
        domainLabel: 'Donor Note',
        accentHex: '#e11d48',
        setupKind: 'donor_email',
        title: 'Thank you Elena',
      });
    });

    it('maps SidePortalLiveDraftPayload entries into SidePortalArtifactItem entries with default and cross-domain metadata', () => {
      const artifact = liveDraftToArtifactItem({
        id: 'live-1',
        kind: 'stewardship_note',
        title: 'Thank-You Note: Elena',
        donorName: 'Elena Morales',
        subject: 'Thank you',
        fallbackBody: 'Thank you for your gift.',
        prompt: 'Draft note.',
        citations: ['Gift #101'],
        autoStream: false,
      });

      expect(artifact.liveDraftId).toBe('live-1');
      expect(artifact.domainLabel).toBe('Donors');
      expect(artifact.accentHex).toBe('#db2777');
      expect(artifact.setupKind).toBe('donor_email');

      const financeArtifact = liveDraftToArtifactItem({
        id: 'live-fin-1',
        kind: 'donor_brief',
        title: 'Q3 Treasurer Memo',
        subject: 'Q3 Cash Position',
        fallbackBody: 'Restricted funds remain balanced.',
        prompt: 'Summarize Q3 cash position.',
        citations: ['Operating Account #402'],
        autoStream: false,
        domainLabel: 'Finances',
        accentHex: '#15803d',
        eyebrowLabel: 'Finances Memo',
        artifactKind: 'board-memo',
      });

      expect(financeArtifact.domainLabel).toBe('Finances');
      expect(financeArtifact.accentHex).toBe('#15803d');
      expect(financeArtifact.subtitle).toContain('Finances Memo');
    });
  });

  describe('extractSidePortalRunLogs', () => {
    it('extracts step traces and citation counts from assistant turns', () => {
      const logs = extractSidePortalRunLogs([
        {
          id: 'conv-1',
          title: 'Grant Check',
          messages: [
            {
              id: 'turn-84',
              role: 'assistant',
              content: 'Checked eligibility.',
              steps: [
                { label: 'Read FY25 Form 990', status: 'done' },
                { label: 'Verified Grants.gov RFA ceiling', status: 'done' },
              ],
              citations: [{ label: 'FY25 Form 990' }],
            },
          ],
        },
      ]);

      expect(logs).toHaveLength(1);
      expect(logs[0]?.citationCount).toBe(1);
      expect(logs[0]?.steps).toEqual(['Read FY25 Form 990', 'Verified Grants.gov RFA ceiling']);
    });
  });

  describe('SIDE_PORTAL_SETUP_CATALOG', () => {
    it('supports goal, grant, donor_email, program, campaign, and event setups', () => {
      expect(Object.keys(SIDE_PORTAL_SETUP_CATALOG)).toEqual([
        'goal',
        'grant',
        'donor_email',
        'program',
        'campaign',
        'event',
      ]);
      const defaults = defaultSetupValues('goal', { currentGoalBaseline: 142800 });
      const preview = buildSidePortalSetupPreview('goal', defaults, 142800, {
        orgName: 'Harbor Civic Arts',
      });
      expect(preview.headline).toContain('Goal');
      expect(preview.eyebrow).toContain('Harbor Civic Arts');
      expect(preview.summaryLines.some((line) => line.includes('$142,800'))).toBe(true);
    });
  });
});
