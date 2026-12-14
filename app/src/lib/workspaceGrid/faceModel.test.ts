import { describe, expect, it, vi } from 'vitest';
import {
  cardStateOf,
  figureLine,
  plural,
  pluralCount,
  readNotReady,
  type CardDataRead,
  type FaceCount,
  type FaceFigure,
  type FaceModel,
} from './faceModel';

describe('faceModel shared primitives', () => {
  it('returns loading or failed FaceModel until read state is ready', () => {
    const loading: CardDataRead = { state: 'loading', error: null };
    const failed: CardDataRead = { state: 'failed', error: 'offline' };
    const ready: CardDataRead = { state: 'ready', error: null };

    expect(readNotReady(loading, 'Failed to load.')).toEqual({ state: 'loading' });
    expect(readNotReady(failed, 'Failed to load.')).toEqual({
      state: 'failed',
      sentence: 'Failed to load.',
    });
    expect(readNotReady(ready, 'Failed to load.')).toBeNull();
  });

  it('maps FaceModel states to CardState including optional emptyAction and hiddenMessage', () => {
    const retry = vi.fn();
    const onClick = vi.fn();
    const readyFace: FaceModel<{ figure: FaceFigure }> = {
      state: 'ready',
      figure: { value: 3, unit: 'programs' },
    };
    const hiddenFace: FaceModel<never, { state: 'hidden' }> = { state: 'hidden' };

    expect(cardStateOf({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    expect(cardStateOf({ state: 'failed', sentence: 'Error.' }, retry)).toEqual({
      status: 'error',
      retry,
    });
    expect(cardStateOf({ state: 'empty', sentence: 'Empty.' }, retry)).toEqual({
      status: 'empty',
      message: 'Empty.',
    });
    expect(
      cardStateOf({ state: 'empty', sentence: 'Empty.' }, retry, {
        emptyAction: { label: 'Add', onClick },
      }),
    ).toEqual({
      status: 'empty',
      message: 'Empty.',
      action: { label: 'Add', onClick },
    });
    expect(cardStateOf(hiddenFace, retry, { hiddenMessage: 'Gate off.' })).toEqual({
      status: 'empty',
      message: 'Gate off.',
    });
    expect(cardStateOf(hiddenFace, retry)).toEqual({ status: 'ready' });
    expect(cardStateOf(readyFace, retry)).toEqual({ status: 'ready' });
  });

  it('formats singular/plural labels, counts, and ratio figures', () => {
    expect([
      plural(0, 'item', 'items'),
      plural(1, 'item', 'items'),
      plural(5, 'item', 'items'),
    ]).toEqual(['items', 'item', 'items']);
    expect([pluralCount(1, 'gift', 'gifts'), pluralCount(2_500, 'gift', 'gifts')]).toEqual([
      '1 gift',
      '2,500 gifts',
    ]);
    const count: FaceCount = { value: 4, of: 5, unit: 'recorded' };
    expect(figureLine(count)).toBe('4 of 5 recorded');
  });
});
