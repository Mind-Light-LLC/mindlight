import { describe, expect, it } from 'vitest';
import { stripCitationMarkers } from './stripCitationMarkers';

describe('stripCitationMarkers', () => {
  it('removes a complete marker, the real captured case', () => {
    const streamed =
      '**Urban Canopy & Forestry Initiative** [program:5de0fd37-8632-4446-ba59-e8bce4fd629d] Monthly tree-planting.';
    expect(stripCitationMarkers(streamed)).toBe(
      '**Urban Canopy & Forestry Initiative** Monthly tree-planting.',
    );
    expect(stripCitationMarkers(streamed)).not.toContain('5de0fd37');
  });

  it('hides a marker the stream has only half delivered', () => {
    // The reader must never see a fragment either, so a trailing partial is held
    // back until it completes.
    expect(stripCitationMarkers('Coding is overdue. [program:5de0f')).toBe('Coding is overdue.');
    expect(stripCitationMarkers('Coding is overdue. [prog')).toBe('Coding is overdue.');
    expect(stripCitationMarkers('Coding is overdue. [')).toBe('Coding is overdue.');
  });

  it('removes every marker kind the system prompt instructs', () => {
    for (const kind of ['program', 'donation', 'financial', 'event', 'campaign', 'team']) {
      expect(stripCitationMarkers(`A fact [${kind}:abc-123] here.`)).toBe('A fact here.');
    }
  });

  it('removes several markers in one sentence', () => {
    expect(stripCitationMarkers('A [program:p1] and B [campaign:c2] both moved.')).toBe(
      'A and B both moved.',
    );
  });

  it('leaves a square bracket that is not a marker alone', () => {
    expect(stripCitationMarkers('Use the [draft] label for this.')).toBe(
      'Use the [draft] label for this.',
    );
    expect(stripCitationMarkers('An array like [1, 2, 3] stays.')).toBe(
      'An array like [1, 2, 3] stays.',
    );
  });

  it('leaves ordinary prose untouched', () => {
    const plain = 'Three things are waiting on you today.';
    expect(stripCitationMarkers(plain)).toBe(plain);
  });

  it('tolerates empty and non-string input', () => {
    expect(stripCitationMarkers('')).toBe('');
    expect(stripCitationMarkers(undefined as unknown as string)).toBe('');
    expect(stripCitationMarkers(null as unknown as string)).toBe('');
  });

  it('uses the same marker grammar as the Edge cite-or-strip', () => {
    // Edge: agent/verifyTurn.ts MARKER_STRIP_RE = /\s*\[[a-z]+:[^\]]+\]/gi
    // Lowercase-or-mixed kind, colon, any non-bracket id, optional leading space.
    expect(stripCitationMarkers('x [PROGRAM:P1] y')).toBe('x y');
    expect(stripCitationMarkers('x [program:a b/c_1] y')).toBe('x y');
    expect(stripCitationMarkers('x [program1:p1] y')).toBe('x [program1:p1] y');
  });
});
