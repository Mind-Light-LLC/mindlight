import { describe, expect, it } from 'vitest';
import { toIngestSummary, type IngestSummary } from '@api';
import {
  destinationLabel,
  filingLine,
  headline,
  provenanceLine,
  renameLine,
  wasRead,
} from './ingestCardCopy';

/**
 * The card's honesty rules.
 *
 * Every case here is a sentence the user reads, and the thing under test is
 * whether the card can ever claim more than the pipeline actually did.
 */

const BASE: IngestSummary = {
  workspaceFileId: 'f1',
  status: 'succeeded',
  tier: 'pdf_textlayer',
  title: 'FY26 Grant Guidelines',
  documentType: 'grant guidelines',
  discipline: 'development',
  folder: 'grant-proposals',
  confidence: 0.9,
  summary: 'A funder notice describing deadlines and award sizes.',
  facts: [{ fact: 'Due March 1', evidenceQuote: 'Applications are due March 1, 2026.' }],
  previousTitle: 'guidelines_final_v3.pdf',
};

describe('provenance', () => {
  it('names how the bytes were read, for every tier', () => {
    expect(provenanceLine({ ...BASE, tier: 'text' })).toMatch(/read as text/i);
    expect(provenanceLine({ ...BASE, tier: 'ooxml' })).toMatch(/document body/i);
    expect(provenanceLine({ ...BASE, tier: 'pdf_textlayer' })).toMatch(/text layer/i);
    expect(provenanceLine({ ...BASE, tier: 'model_vision' })).toMatch(/looking at the pages/i);
  });

  it('says plainly when nothing could be read', () => {
    // The load-bearing sentence. Without it a user believes Phil can answer
    // from a document Phil never saw.
    const line = provenanceLine({ ...BASE, tier: 'none' });
    expect(line).toMatch(/could not read/i);
    expect(line).toMatch(/cannot answer from inside it/i);
    expect(wasRead({ ...BASE, tier: 'none' })).toBe(false);
  });
});

describe('filing', () => {
  it('reads back the proposed destination', () => {
    expect(destinationLabel('development', 'grant-proposals')).toBe(
      'Development / Grant proposals',
    );
    expect(destinationLabel('finances', null)).toBe('Finances');
    expect(destinationLabel(null, null)).toBeNull();
  });

  it('a folder that is not real for the discipline degrades to the discipline alone', () => {
    expect(destinationLabel('finances', 'major-gifts')).toBe('Finances');
  });

  it('says why a read file stayed unfiled, rather than staying silent', () => {
    const line = filingLine({ ...BASE, discipline: null, folder: null });
    expect(line).toMatch(/stays Unfiled/i);
  });

  it('offers no filing sentence at all when nothing was read', () => {
    expect(filingLine({ ...BASE, tier: 'none', discipline: null, folder: null })).toBeNull();
  });
});

describe('rename', () => {
  it('shows what the file is currently called, so a rename is never silent', () => {
    expect(renameLine(BASE)).toBe('Currently saved as guidelines_final_v3.pdf');
  });

  it('says nothing when the name is not actually changing', () => {
    expect(renameLine({ ...BASE, previousTitle: BASE.title })).toBeNull();
    expect(renameLine({ ...BASE, previousTitle: null })).toBeNull();
  });
});

describe('headline', () => {
  it('leads with the failure when there is one', () => {
    expect(headline({ ...BASE, tier: 'none' })).toMatch(/not readable/i);
  });

  it('does not promise findings when there is no title', () => {
    expect(headline({ ...BASE, title: null })).toBe('Saved and read');
  });
});

describe('toIngestSummary', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    workspace_file_id: 'f1',
    status: 'succeeded',
    extraction_tier: 'pdf_textlayer',
    derived: { title: 'A title', summary: 'A summary.' },
    ...over,
  });

  it('maps a derived row', () => {
    const s = toIngestSummary(row());
    expect(s?.title).toBe('A title');
    expect(s?.tier).toBe('pdf_textlayer');
  });

  it('shows nothing for a pending row', () => {
    expect(toIngestSummary(row({ status: 'pending' }))).toBeNull();
  });

  it('shows nothing when a file was read but produced no derivation', () => {
    // Not an error and not worth interrupting anyone for.
    expect(toIngestSummary(row({ derived: null }))).toBeNull();
  });

  it('DOES surface an unreadable file, because silence there misleads', () => {
    const s = toIngestSummary(
      row({ derived: null, extraction_tier: 'none', status: 'unsupported' }),
    );
    expect(s).not.toBeNull();
    expect(s?.tier).toBe('none');
    expect(s?.title).toBeNull();
  });

  it('drops facts that arrive without their evidence', () => {
    const s = toIngestSummary(
      row({
        derived: {
          title: 'T',
          summary: 'S',
          facts: [
            { fact: 'kept', evidenceQuote: 'because it has a quote' },
            { fact: 'dropped, no quote' },
            { evidenceQuote: 'dropped, no fact' },
            'nonsense',
          ],
        },
      }),
    );
    expect(s?.facts).toEqual([{ fact: 'kept', evidenceQuote: 'because it has a quote' }]);
  });

  it('never throws on junk', () => {
    expect(toIngestSummary(null)).toBeNull();
    expect(toIngestSummary('x')).toBeNull();
    expect(toIngestSummary({})).toBeNull();
  });
});
