import { describe, it, expect } from 'vitest';
import {
  grantAnswerEntries,
  isAnswerStale,
  matchesLibraryQuery,
  partitionLibrary,
  parseAnswerProvenance,
  buildProvenanceMap,
} from './answerLibraryModel';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'kb-1',
  label: 'Mission',
  content: 'We serve youth in Pasadena.',
  source_type: 'grant_answer',
  ...over,
});

describe('answerLibraryModel', () => {
  it('ignores malformed answer content without failing the whole library', () => {
    expect(
      grantAnswerEntries([null, [], row({ content: 7 }), row({ content: {} }), row()]),
    ).toHaveLength(1);
    expect(grantAnswerEntries([row({ label: 12 })])[0].label).toBe('Past answer');
  });
  it('keeps only grant answers and lists newest first', () => {
    const entries = grantAnswerEntries([
      row({ id: 'old', content: 'Older.' }),
      row({ id: 'new', content: 'Newer.' }),
      { id: 'x', label: 'Boilerplate', content: 'x', source_type: 'manual' },
    ]);
    expect(entries.map((e) => e.id)).toEqual(['new', 'old']);
  });

  it('splits current from history without dropping abandoned rows', () => {
    const entries = grantAnswerEntries([
      row({ id: 'now', content: 'Current practice.' }),
      row({
        id: 'old',
        content: 'Abandoned habit.',
        superseded_at: '2026-08-01T00:00:00Z',
        supersede_kind: 'abandoned',
      }),
    ]);
    const { current, history } = partitionLibrary(entries);
    expect(current.map((e) => e.id)).toEqual(['now']);
    expect(history.map((e) => e.id)).toEqual(['old']);
    expect(history[0].supersedeKind).toBe('abandoned');
  });

  it('filters by label or body', () => {
    const entry = grantAnswerEntries([row()])[0];
    expect(matchesLibraryQuery(entry, 'youth')).toBe(true);
    expect(matchesLibraryQuery(entry, 'budget')).toBe(false);
  });

  it('flags answers older than six months as stale and computes word/reuse counts', () => {
    const now = new Date('2026-10-01T00:00:00Z');
    expect(isAnswerStale('2026-02-01T00:00:00Z', now)).toBe(true);
    expect(isAnswerStale('2026-07-01T00:00:00Z', now)).toBe(false);
    expect(isAnswerStale(null, now)).toBe(false);

    const entries = grantAnswerEntries(
      [
        row({
          id: 'stale-row',
          content: 'One two three four five.',
          updated_at: '2026-02-01T00:00:00Z',
          metadata: { reuse_count: 3 },
        }),
      ],
      now,
    );
    expect(entries[0].stale).toBe(true);
    expect(entries[0].wordCount).toBe(5);
    expect(entries[0].reuseCount).toBe(3);
  });

  describe('parseAnswerProvenance', () => {
    it('returns null for null, undefined, non-object, or array input', () => {
      expect(parseAnswerProvenance(null)).toBeNull();
      expect(parseAnswerProvenance(undefined)).toBeNull();
      expect(parseAnswerProvenance('string')).toBeNull();
      expect(parseAnswerProvenance(42)).toBeNull();
      expect(parseAnswerProvenance([])).toBeNull();
    });

    it('returns null for an empty metadata object', () => {
      expect(parseAnswerProvenance({})).toBeNull();
    });

    it('returns null for metadata with no recognizable provenance fields', () => {
      expect(parseAnswerProvenance({ random_key: 'value' })).toBeNull();
    });

    it('parses grant-kb-capture cited_evidence with valid items', () => {
      const result = parseAnswerProvenance({
        cited_evidence: [
          {
            label: 'Report 2026',
            source_type: 'document',
            snippet: 'Key finding here.',
          },
          { label: 'Survey data', source_type: 'survey' },
        ],
      });
      expect(result).not.toBeNull();
      expect(result!.citedEvidence).toHaveLength(2);
      expect(result!.citedEvidence[0].label).toBe('Report 2026');
      expect(result!.citedEvidence[0].snippet).toBe('Key finding here.');
      expect(result!.citedEvidence[1].snippet).toBeUndefined();
    });

    it('skips cited_evidence items missing label or source_type', () => {
      const result = parseAnswerProvenance({
        cited_evidence: [
          { label: 'Valid', source_type: 'doc' },
          { source_type: 'doc' },
          { label: 'No type' },
          null,
          'string item',
          [],
        ],
        application_id: 'app-1',
      });
      expect(result!.citedEvidence).toHaveLength(1);
      expect(result!.citedEvidence[0].label).toBe('Valid');
    });

    it('parses application_id and funder_question from grant-kb-capture', () => {
      const result = parseAnswerProvenance({
        application_id: 'app-abc',
        funder_question: 'What need do you address?',
      });
      expect(result!.applicationId).toBe('app-abc');
      expect(result!.funderQuestion).toBe('What need do you address?');
      expect(result!.isImported).toBe(false);
    });

    it('returns null when cited_evidence is empty and no other fields', () => {
      expect(parseAnswerProvenance({ cited_evidence: [] })).toBeNull();
    });

    it('parses past-grant-upload fields using real writer payload', () => {
      const result = parseAnswerProvenance({
        captured_from: 'past_grant_upload',
        question: 'Describe your organization.',
        section: 'Organizational Background',
        file_id: 'file-abc',
        file_name: 'watershed-app-2025.pdf',
        funder_name: 'Sierra Ridge Foundation',
        outcome: null,
        answer_index: 0,
      });
      expect(result).not.toBeNull();
      expect(result!.isImported).toBe(true);
      expect(result!.funderQuestion).toBe('Describe your organization.');
      expect(result!.section).toBe('Organizational Background');
      expect(result!.fileInfo).toEqual({
        fileName: 'watershed-app-2025.pdf',
        fileId: 'file-abc',
      });
      expect(result!.citedEvidence).toHaveLength(0);
      expect(result!.applicationId).toBeNull();
    });

    it('uses funder_question over question when both present', () => {
      const result = parseAnswerProvenance({
        funder_question: 'From grant-kb-capture',
        question: 'From past-grant-upload',
        application_id: 'app-1',
      });
      expect(result!.funderQuestion).toBe('From grant-kb-capture');
    });

    it('falls back to question when funder_question absent', () => {
      const result = parseAnswerProvenance({
        question: 'Fallback question',
        application_id: 'app-1',
      });
      expect(result!.funderQuestion).toBe('Fallback question');
    });

    it('returns isImported false for non-upload captured answers', () => {
      const result = parseAnswerProvenance({ application_id: 'app-1' });
      expect(result!.isImported).toBe(false);
    });

    it('rejects array as metadata', () => {
      expect(parseAnswerProvenance([{ application_id: 'app-1' }])).toBeNull();
    });

    it('handles non-string application_id defensively', () => {
      const result = parseAnswerProvenance({
        application_id: 123,
        funder_question: 'Q?',
      });
      expect(result!.applicationId).toBeNull();
      expect(result!.funderQuestion).toBe('Q?');
    });

    it('handles blank application_id as null', () => {
      const result = parseAnswerProvenance({
        application_id: '   ',
        funder_question: 'Q?',
      });
      expect(result!.applicationId).toBeNull();
    });
  });

  describe('buildProvenanceMap', () => {
    it('returns an empty map for non-array input', () => {
      expect(buildProvenanceMap(null).size).toBe(0);
      expect(buildProvenanceMap({}).size).toBe(0);
    });

    it('builds provenance only for rows with parseable metadata', () => {
      const rows = [
        row({ id: 'a', metadata: { application_id: 'app-1' } }),
        row({ id: 'b' }),
        row({
          id: 'c',
          source_type: 'manual',
          metadata: { application_id: 'app-2' },
        }),
      ];
      const map = buildProvenanceMap(rows);
      expect(map.size).toBe(1);
      expect(map.get('a')!.applicationId).toBe('app-1');
      expect(map.has('b')).toBe(false);
      expect(map.has('c')).toBe(false);
    });

    it('skips rows with missing or blank id', () => {
      const rows = [
        {
          id: '',
          label: 'x',
          content: 'x',
          source_type: 'grant_answer',
          metadata: { application_id: 'app-1' },
        },
        {
          id: '   ',
          label: 'y',
          content: 'y',
          source_type: 'grant_answer',
          metadata: { application_id: 'app-2' },
        },
      ];
      expect(buildProvenanceMap(rows).size).toBe(0);
    });
  });
});
