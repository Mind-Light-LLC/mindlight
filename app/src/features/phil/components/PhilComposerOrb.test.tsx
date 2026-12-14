import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhilComposerOrb, philComposerOrbState } from './PhilComposerOrb';
import { setDraftAwaiting } from '../runtime/philAwaitingDrafts';

describe('philComposerOrbState', () => {
  const none = { working: false, waiting: false, composing: false };

  it('is idle when nothing is happening', () => {
    expect(philComposerOrbState(none)).toBe('idle');
  });

  it('follows the person while they type', () => {
    expect(philComposerOrbState({ ...none, composing: true })).toBe('following');
  });

  it('waits on the person when a draft needs their yes, even while they type', () => {
    expect(philComposerOrbState({ ...none, waiting: true, composing: true })).toBe('waiting');
  });

  it('reads while Phil works, whatever else is true', () => {
    expect(philComposerOrbState({ working: true, waiting: true, composing: true })).toBe('reading');
  });
});

describe('PhilComposerOrb', () => {
  it('renders no decorative sphere element in the composer', () => {
    setDraftAwaiting('orb-test-draft', true);
    const { container } = render(<PhilComposerOrb input="Thank them" working={false} />);
    expect(screen.queryByTestId('phil-composer-orb')).toBeNull();
    expect(container).toBeEmptyDOMElement();
    setDraftAwaiting('orb-test-draft', false);
  });
});
