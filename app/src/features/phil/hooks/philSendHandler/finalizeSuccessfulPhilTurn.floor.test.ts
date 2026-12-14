import { describe, expect, it } from 'vitest';
import { computePhilResponseFloor, streamedFloorText } from './finalizeSuccessfulPhilTurn.floor';

describe('computePhilResponseFloor', () => {
  const streamed = 'You have two open grants: the Ford renewal and the Mellon capacity grant.';

  it('uses the streamed prose when the verified text is empty on a completed turn', () => {
    const result = computePhilResponseFloor({
      verifiedText: '',
      streamedText: streamed,
      philStatus: 'completed',
      sentAttachment: false,
    });
    expect(result.responseContent).toBe(streamed);
    expect(result.streamedFloorUsed).toBe(true);
  });

  it('treats a null status (plain answer) as a normal answer turn', () => {
    const result = computePhilResponseFloor({
      verifiedText: '',
      streamedText: streamed,
      philStatus: null,
      sentAttachment: false,
    });
    expect(result.responseContent).toBe(streamed);
    expect(result.streamedFloorUsed).toBe(true);
  });

  it('uses the streamed prose when the verified text collapsed below 60% of it', () => {
    const result = computePhilResponseFloor({
      verifiedText: 'Two grants.',
      streamedText: streamed,
      philStatus: 'completed',
      sentAttachment: false,
    });
    expect(result.responseContent).toBe(streamed);
    expect(result.streamedFloorUsed).toBe(true);
  });

  it('keeps the verified text when it is substantive (>= 60% of the streamed length)', () => {
    const verified = 'You have two open grants right now: Ford renewal and Mellon capacity.';
    const result = computePhilResponseFloor({
      verifiedText: verified,
      streamedText: streamed,
      philStatus: 'completed',
      sentAttachment: false,
    });
    expect(result.responseContent).toBe(verified);
    expect(result.streamedFloorUsed).toBe(false);
  });

  it('never surfaces streamed prose for a withholding status (abstained)', () => {
    const result = computePhilResponseFloor({
      verifiedText: 'I need more information before I can answer.',
      streamedText: streamed,
      philStatus: 'abstained',
      sentAttachment: false,
    });
    expect(result.responseContent).toBe('I need more information before I can answer.');
    expect(result.streamedFloorUsed).toBe(false);
  });

  it('never surfaces streamed prose for blocked or clarify statuses', () => {
    for (const status of ['blocked', 'clarify'] as const) {
      const result = computePhilResponseFloor({
        verifiedText: '',
        streamedText: streamed,
        philStatus: status,
        sentAttachment: false,
      });
      expect(result.streamedFloorUsed).toBe(false);
      // Falls through to the empty fallback, not the streamed prose.
      expect(result.responseContent).toBe('Got it. Anything else?');
    }
  });

  it('falls back to the "Got it" line only when both texts are empty', () => {
    const result = computePhilResponseFloor({
      verifiedText: '',
      streamedText: '',
      philStatus: 'completed',
      sentAttachment: false,
    });
    expect(result.responseContent).toBe('Got it. Anything else?');
    expect(result.streamedFloorUsed).toBe(false);
  });

  it('uses the attachment fallback when both texts are empty and an attachment was sent', () => {
    const result = computePhilResponseFloor({
      verifiedText: '',
      streamedText: '',
      philStatus: 'completed',
      sentAttachment: true,
    });
    expect(result.responseContent).toContain('attachment');
    expect(result.streamedFloorUsed).toBe(false);
  });
});

describe('streamedFloorText', () => {
  const stripped = 'Your top donor gave $50,000 last year. Review attendance first.';

  it('returns the trimmed streamed content for reviewed text', () => {
    expect(streamedFloorText({ content: `  ${stripped} ` })).toBe(stripped);
  });

  it('never returns provisional text, so a stripped claim cannot come back', () => {
    const streamedText = streamedFloorText({ content: stripped, contentProvisional: true });
    expect(streamedText).toBe('');
    const result = computePhilResponseFloor({
      verifiedText: 'Review attendance first.',
      streamedText,
      philStatus: 'completed',
      sentAttachment: false,
    });
    expect(result.responseContent).toBe('Review attendance first.');
    expect(result.responseContent).not.toContain('$50,000');
    expect(result.streamedFloorUsed).toBe(false);
  });

  it('returns empty for a missing row or non-string content', () => {
    expect(streamedFloorText(undefined)).toBe('');
    expect(streamedFloorText({ content: 42 })).toBe('');
  });
});
