/**
 * One NDJSON line in, one routed record out: parsing and the sink each frame
 * type reaches. Terminal frames are reported, never sent to a sink.
 */
import { describe, expect, it, vi } from 'vitest';
import { parseNdjsonLine, processRecord } from './philChatNdjsonStreamRecords';

describe('parseNdjsonLine', () => {
  it('parses one object per line and ignores blanks, junk and non-objects', () => {
    expect(parseNdjsonLine('{"type":"result"}\r')).toEqual({ type: 'result' });
    expect(parseNdjsonLine('   ')).toBeNull();
    expect(parseNdjsonLine('{not json')).toBeNull();
    expect(parseNdjsonLine('[1,2]')).toBeNull();
    expect(parseNdjsonLine('"text"')).toBeNull();
  });
});

describe('processRecord', () => {
  const sinks = () => ({
    onProgressFrame: vi.fn(),
    onModelDelta: vi.fn(),
    onBlockFrame: vi.fn(),
    onProvisionalDelta: vi.fn(),
    onStatusFrame: vi.fn(),
  });

  it('reports terminal frames without touching a sink', () => {
    const s = sinks();
    expect(processRecord({ type: 'result', payload: {} }, s)).toBe('result');
    expect(processRecord({ type: 'error', message: 'x' }, s)).toBe('error');
    expect(Object.values(s).every((fn) => fn.mock.calls.length === 0)).toBe(true);
  });

  it('drops keep-alives and routes a status frame only to the status sink', () => {
    const s = sinks();
    expect(processRecord({ v: 1, type: 'keepalive' }, s)).toBe('continue');
    const status = { v: 1, type: 'status', payload: { reason: 'retrying', elapsedMs: 5 } };
    expect(processRecord(status, s)).toBe('continue');
    expect(s.onStatusFrame).toHaveBeenCalledWith(status);
    expect(s.onProgressFrame).not.toHaveBeenCalled();
  });

  it('routes text, provisional and block frames to their sinks', () => {
    const s = sinks();
    processRecord({ v: 1, type: 'model_delta', payload: { delta: 'Hi' } }, s);
    processRecord({ v: 1, type: 'model_provisional', payload: { delta: 'draft', reset: true } }, s);
    processRecord({ v: 1, type: 'block_start', payload: { index: 0, kind: 'prose' } }, s);
    expect(s.onModelDelta).toHaveBeenCalledWith('Hi');
    expect(s.onProvisionalDelta).toHaveBeenCalledWith('draft', true);
    expect(s.onBlockFrame).toHaveBeenCalledTimes(1);
  });

  it('relays progress frames with a safe payload and ignores unknown types', () => {
    const s = sinks();
    expect(processRecord({ type: 'tool_start', correlationId: 'c', payload: [1] }, s)).toBe(
      'continue',
    );
    expect(s.onProgressFrame).toHaveBeenCalledWith({
      type: 'tool_start',
      correlationId: 'c',
      payload: {},
    });
    expect(processRecord({ type: 'something_new' }, s)).toBe('noop');
    expect(processRecord({ type: 'model_delta', payload: { delta: 'x' } })).toBe('continue');
  });

  it('routes live beat, ack, and reaction frames to onProgressFrame', () => {
    const s = sinks();
    const beatPayload = {
      index: 0,
      kind: 'conversational',
      text: 'Checking your open grants now.',
      blocks: [],
      citations: [],
      expects: 'none',
      workItemId: null,
    };
    expect(
      processRecord({ v: 1, type: 'beat', correlationId: 'c1', payload: beatPayload }, s),
    ).toBe('continue');
    expect(
      processRecord({ v: 1, type: 'ack', correlationId: 'c1', payload: { text: 'On it.' } }, s),
    ).toBe('continue');
    expect(
      processRecord({ v: 1, type: 'reaction', correlationId: 'c1', payload: { emoji: '✨' } }, s),
    ).toBe('continue');

    expect(s.onProgressFrame).toHaveBeenCalledTimes(3);
    expect(s.onProgressFrame).toHaveBeenNthCalledWith(1, {
      type: 'beat',
      correlationId: 'c1',
      payload: beatPayload,
    });
  });
});
