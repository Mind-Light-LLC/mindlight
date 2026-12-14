import { describe, expect, it } from 'vitest';

import {
  memoryLearnedAt,
  resolveMemoryActorName,
  resolveMemoryAttribution,
  resolveMemoryChannel,
  resolveMemoryProvenance,
  sanitizeFactDisplayText,
} from './memoryProvenance';
import type { MemoryEntry } from '../types';

const entry = (over: Partial<MemoryEntry>): MemoryEntry => ({ id: over.id ?? 'm', ...over });

describe('resolveMemoryProvenance', () => {
  it('trusts the stamped column above all', () => {
    expect(resolveMemoryProvenance(entry({ provided_or_inferred: 'provided' }))).toBe('provided');
    expect(resolveMemoryProvenance(entry({ provided_or_inferred: 'inferred' }))).toBe('inferred');
  });

  it('treats a correction or explicit agent import as provided', () => {
    expect(resolveMemoryProvenance(entry({ structured_payload: { corrected_by: 'u1' } }))).toBe(
      'provided',
    );
    expect(
      resolveMemoryProvenance(entry({ structured_payload: { imported_from: 'Claude' } })),
    ).toBe('provided');
  });

  it('reads source_class signals', () => {
    expect(
      resolveMemoryProvenance(entry({ structured_payload: { source_class: 'user_stated' } })),
    ).toBe('provided');
    expect(
      resolveMemoryProvenance(entry({ structured_payload: { source_class: 'phil_derived' } })),
    ).toBe('inferred');
  });

  it('reads source_refs when structured payload is silent', () => {
    expect(resolveMemoryProvenance(entry({ source_refs: [{ source: 'website_import' }] }))).toBe(
      'inferred',
    );
    expect(
      resolveMemoryProvenance(entry({ source_refs: [{ source: 'memory_console_correction' }] })),
    ).toBe('provided');
  });

  it('returns unknown when there is no signal', () => {
    expect(resolveMemoryProvenance(entry({ content: 'x' }))).toBe('unknown');
    expect(
      resolveMemoryProvenance(entry({ structured_payload: { source_class: 'operator_action' } })),
    ).toBe('unknown');
  });
});

describe('memoryLearnedAt', () => {
  it('prefers observed_at, then updated_at, then created_at', () => {
    expect(memoryLearnedAt(entry({ observed_at: '2026-01-01', created_at: '2026-02-02' }))).toBe(
      '2026-01-01',
    );
    expect(memoryLearnedAt(entry({ updated_at: '2026-03-03', created_at: '2026-02-02' }))).toBe(
      '2026-03-03',
    );
    expect(memoryLearnedAt(entry({ created_at: '2026-02-02' }))).toBe('2026-02-02');
    expect(memoryLearnedAt(entry({}))).toBeNull();
  });
});

describe('sanitizeFactDisplayText', () => {
  it('strips raw web scraper tails and placeholder EINs', () => {
    const raw =
      'Organization dossier for Verbatim (EIN 00-0000000) based in Franklin, LA. Recorded mission: Serve youth. Public web & history findings: # VERBATIM REPORTERS OF LOUISIANA Revenue -100.0$0';
    expect(sanitizeFactDisplayText(raw)).toBe(
      'Organization dossier for Verbatim based in Franklin, LA. Recorded mission: Serve youth.',
    );
  });
});

describe('resolveMemoryAttribution', () => {
  it('resolves iMessage channel and team member name', () => {
    const e = entry({
      profile_id: 'u-1',
      scope: 'nonprofit',
      visibility: 'team',
      source_refs: [{ source: 'phil-v3.imessage.turn_capture' }],
      structured_payload: { channel: 'imessage' },
    });
    const attr = resolveMemoryAttribution(e, [{ profile_id: 'u-1', full_name: 'Dishant Pujara' }]);
    expect(attr.actorName).toBe('Dishant Pujara');
    expect(attr.channel).toBe('imessage');
    expect(attr.channelLabel).toBe('via iMessage');
    expect(attr.summaryLine).toBe('Updated by Dishant Pujara via iMessage · Shared with team');
  });

  it('resolves imported agent attribution and private scope', () => {
    const e = entry({
      scope: 'user',
      visibility: 'private',
      structured_payload: {
        updated_by_name: 'Ada Iyer',
        imported_from: 'Claude',
      },
    });
    expect(resolveMemoryChannel(e)).toEqual({
      channel: 'imported_agent',
      label: 'Imported from Claude',
    });
    expect(resolveMemoryActorName(e)).toBe('Ada Iyer');
    expect(resolveMemoryAttribution(e).summaryLine).toBe(
      'Updated by Ada Iyer Imported from Claude · Only me',
    );
  });
});
