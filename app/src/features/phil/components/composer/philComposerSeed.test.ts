import React from 'react';
import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { seedPhilComposer } from './philComposerSeed';

/** A controlled textarea named like Phil's composer; its value lives in React state. */
function Composer({
  hostProps = {},
  readOnly = false,
}: {
  /** React 18 keeps `hidden` only as a boolean and passes `inert` through as a string. */
  hostProps?: Record<string, string | boolean>;
  readOnly?: boolean;
}) {
  const [value, setValue] = React.useState('');
  return React.createElement(
    'div',
    hostProps,
    React.createElement('textarea', {
      'aria-label': 'Message Phil',
      value,
      readOnly,
      onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setValue(event.target.value),
    }),
    React.createElement('output', { 'data-testid': 'state' }, value),
  );
}

describe('seedPhilComposer', () => {
  it('fills the composer through its own onChange, the way typing does, and focuses it', () => {
    render(React.createElement(Composer));
    let seeded = false;
    act(() => {
      seeded = seedPhilComposer('Change this draft: ');
    });
    expect(seeded).toBe(true);
    const composer = screen.getByRole('textbox', { name: 'Message Phil' }) as HTMLTextAreaElement;
    expect(composer.value).toBe('Change this draft: ');
    // The controlled state saw it too, so the next render keeps the text.
    expect(screen.getByTestId('state')).toHaveTextContent('Change this draft:');
    expect(composer).toHaveFocus();
    expect(composer.selectionStart).toBe('Change this draft: '.length);
  });

  it('skips a hidden, inert or read-only composer and reports that nothing took the text', () => {
    render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(Composer, { hostProps: { hidden: true } }),
        React.createElement(Composer, { hostProps: { inert: '' } }),
        React.createElement(Composer, { readOnly: true }),
      ),
    );
    let seeded = true;
    act(() => {
      seeded = seedPhilComposer('Change this draft: ');
    });
    expect(seeded).toBe(false);
    for (const state of screen.getAllByTestId('state')) expect(state).toBeEmptyDOMElement();
  });

  it('fills the one composer on screen when another is hidden', () => {
    render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(Composer, { hostProps: { 'aria-hidden': 'true' } }),
        React.createElement(Composer),
      ),
    );
    act(() => {
      seedPhilComposer('Change this draft: ');
    });
    const [hidden, visible] = screen.getAllByTestId('state');
    expect(hidden).toBeEmptyDOMElement();
    expect(visible).toHaveTextContent('Change this draft:');
  });
});
