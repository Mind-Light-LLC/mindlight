import { describe, expect, it } from 'vitest';
import {
  applyPhilJobStreamEventToToolTrace,
  formatPhilJobStreamActivityLines,
  pseudoPhilJobStreamRowFromSyncNdjson,
} from './philJobStreamMerge';
import type { PhilJobStreamDbRow } from './philSupabaseJob';

function streamRow(event_type: string, payload: Record<string, unknown>): PhilJobStreamDbRow {
  return { id: 1, job_id: 'job-1', event_type, payload };
}

describe('formatPhilJobStreamActivityLines', () => {
  it('emits arrow line on tool_start without embedding reasoning text', () => {
    const lines = formatPhilJobStreamActivityLines(
      streamRow('tool_start', { toolName: 'emit_intake_card', reasoning: 'Planning the card' }),
    );
    expect(lines).toEqual(['→ Emit Intake Card…']);
  });

  it('appends thought line after summary on tool_end when traceRow.reasoning present', () => {
    const lines = formatPhilJobStreamActivityLines(
      streamRow('tool_end', {
        stepIndex: 0,
        traceRow: {
          name: 'emit_intake_card',
          ok: true,
          preview: 'intake · done',
          error: null,
          latencyMs: 10,
          reasoning: 'User asked for an event intake draft.',
        },
      }),
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('✓ Emit Intake Card · intake · done');
    expect(lines[1]).toBe('Thought (Emit Intake Card): User asked for an event intake draft.');
  });

  it('returns summary only when tool_end has no reasoning', () => {
    expect(
      formatPhilJobStreamActivityLines(
        streamRow('tool_end', {
          traceRow: {
            name: 'list_open_grants',
            ok: true,
            preview: '3 grants',
            error: null,
            latencyMs: 12,
            reasoning: '',
          },
        }),
      ),
    ).toEqual(['✓ List Open Grants · 3 grants']);
  });

  it('maps pseudo NDJSON stream rows through the same formatters', () => {
    const pseudo = pseudoPhilJobStreamRowFromSyncNdjson(
      'tool_start',
      { toolName: 'list_open_grants', stepIndex: 0, reasoning: '' },
      'phil-http-sync',
    );
    expect(formatPhilJobStreamActivityLines(pseudo)).toEqual(['→ List Open Grants…']);
  });
});

describe('applyPhilJobStreamEventToToolTrace', () => {
  it('appends placeholder on tool_start then replaces on tool_end', () => {
    let trace: Array<Record<string, unknown>> = [];
    trace = applyPhilJobStreamEventToToolTrace(trace, 'tool_start', {
      toolName: 'list_open_grants',
      stepIndex: 0,
      reasoning: 'Checking grants',
    });
    expect(trace).toHaveLength(1);
    expect(trace[0]?.preview).toBe('Running…');

    trace = applyPhilJobStreamEventToToolTrace(trace, 'tool_end', {
      stepIndex: 0,
      traceRow: {
        name: 'list_open_grants',
        args: {},
        ok: true,
        preview: '3 grant(s)',
        error: null,
        latencyMs: 12,
        reasoning: 'Checking grants',
      },
    });
    expect(trace).toHaveLength(1);
    expect(trace[0]?.preview).toBe('3 grant(s)');
  });

  it('ignores unknown event types', () => {
    const trace = [
      { name: 'x', args: {}, ok: true, preview: '', error: null, latencyMs: 0, reasoning: '' },
    ];
    const next = applyPhilJobStreamEventToToolTrace(trace, 'final', {});
    expect(next).toEqual(trace);
  });
});
