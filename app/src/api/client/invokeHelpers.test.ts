import { beforeEach, describe, expect, it } from 'vitest';
import { getEdgeInvokeDetails, setEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { recentFailedCalls, resetFailedCallsForTests } from '@lib/monitoringFailedCalls';
import {
  extractEdgeFunctionErrorMessage,
  looksLikeRawLeak,
  patchInvokeErrorMetadata,
} from './invokeHelpers';

describe('extractEdgeFunctionErrorMessage', () => {
  it('clones Response before json() so non-JSON 429/502/503/504 text bodies still extract cleanly', async () => {
    for (const [status, rawText] of [
      [429, 'Too many requests, please slow down.'],
      [502, 'Bad Gateway: upstream reset'],
      [503, 'Service temporarily unavailable'],
      [504, 'Gateway Timeout'],
    ] as const) {
      const resp = new Response(rawText, {
        status,
        headers: { 'Content-Type': 'text/plain' },
      });
      const extracted = await extractEdgeFunctionErrorMessage({ context: resp });
      expect(extracted).toBe(rawText);
    }
  });

  it('still extracts structured JSON error messages from Response context', async () => {
    const resp = new Response(JSON.stringify({ error: 'Quota exceeded for today.' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
    });
    await expect(extractEdgeFunctionErrorMessage({ context: resp })).resolves.toBe(
      'Quota exceeded for today.',
    );
  });
});

describe('patchInvokeErrorMetadata', () => {
  beforeEach(() => resetFailedCallsForTests());

  it('carries the sent id into the details and the failed-call buffer', () => {
    const friendly = new Error('friendly');
    const raw = { context: new Response('{}', { status: 502 }) };
    patchInvokeErrorMetadata(friendly, raw, 'phil-agent', 'sent-1');
    expect(getEdgeInvokeDetails(friendly)).toEqual({
      functionName: 'phil-agent',
      status: 502,
      path: '/functions/v1/phil-agent',
      correlationId: 'sent-1',
    });
    const recent = recentFailedCalls();
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({
      functionName: 'phil-agent',
      status: 502,
      correlationId: 'sent-1',
    });
  });

  it('keeps the echoed id the direct-fetch path already attached and does not double count', () => {
    const friendly = new Error('friendly');
    setEdgeInvokeDetails(friendly, {
      functionName: 'phil-agent',
      status: 500,
      correlationId: 'echoed',
    });
    patchInvokeErrorMetadata(
      friendly,
      { context: new Response('{}', { status: 500 }) },
      'phil-agent',
      'sent-2',
    );
    expect(getEdgeInvokeDetails(friendly)?.correlationId).toBe('echoed');
    expect(recentFailedCalls()).toHaveLength(0);
  });

  it('leaves an error untouched when there is neither a Response nor an id', () => {
    const friendly = new Error('friendly');
    patchInvokeErrorMetadata(friendly, { message: 'no context' }, 'phil-agent');
    expect(getEdgeInvokeDetails(friendly)).toBeNull();
    expect(recentFailedCalls()).toHaveLength(0);
  });

  // A transport failure never reached the edge, so its id joins nothing.
  it('ignores a sent id when the failure carries no Response', () => {
    const friendly = new Error('friendly');
    patchInvokeErrorMetadata(friendly, { message: 'Failed to fetch' }, 'phil-agent', 'sent-3');
    expect(getEdgeInvokeDetails(friendly)).toBeNull();
    expect(recentFailedCalls()).toHaveLength(0);
  });
});

describe('looksLikeRawLeak', () => {
  // The 2026-08-24 onboarding walkthrough watched this exact PostgREST string
  // render verbatim on the signup email step. PGRST codes start with letters,
  // so the SQLSTATE pattern (\b4[023]...\b) never matched them.
  it('flags PostgREST schema-cache text', () => {
    expect(
      looksLikeRawLeak("Could not find the 'department' column of 'profiles' in the schema cache"),
    ).toBe(true);
  });

  it('flags bare PostgREST codes', () => {
    expect(looksLikeRawLeak('PGRST204')).toBe(true);
    expect(looksLikeRawLeak('error PGRST116: JSON object requested')).toBe(true);
  });

  it('flags Postgres cast errors, which quote raw input back', () => {
    expect(looksLikeRawLeak('invalid input syntax for type uuid: "np_rivertown"')).toBe(true);
  });

  it('still flags the original Postgres and transport shapes', () => {
    expect(looksLikeRawLeak('relation "film_briefs" does not exist')).toBe(true);
    expect(looksLikeRawLeak('new row violates check constraint "amount_positive"')).toBe(true);
    expect(looksLikeRawLeak('42P01')).toBe(true);
    expect(looksLikeRawLeak('Edge Function returned a non-2xx status code')).toBe(true);
    expect(looksLikeRawLeak('   ')).toBe(true);
  });

  // Narrative errors the server wrote on purpose must keep flowing through,
  // or every honest refusal collapses into the generic retry fallback.
  it('passes purpose-written narrative errors', () => {
    expect(looksLikeRawLeak('Grant title is required')).toBe(false);
    expect(
      looksLikeRawLeak(
        'We could not confirm a public website for this EIN, so we cannot verify your work email automatically.',
      ),
    ).toBe(false);
    expect(looksLikeRawLeak('This organization already has a Mind Light administrator.')).toBe(
      false,
    );
  });
});
