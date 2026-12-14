import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilPageTabs, PhilTabPanel } from './PhilPageTabs';
import type { PhilPageTabId } from './philPageTabModel';

function Harness({ start = 'now' }: { start?: PhilPageTabId }) {
  const [tab, setTab] = useState<PhilPageTabId>(start);
  return (
    <>
      <PhilPageTabs active={tab} onSelect={setTab} />
      <PhilTabPanel tab={tab}>
        <p>Body of {tab}</p>
      </PhilTabPanel>
    </>
  );
}

const pill = (name: string) => screen.getByRole('tab', { name });

describe('PhilPageTabs', () => {
  it('names four pills in order and selects one at a time with roving focus', () => {
    render(<Harness />);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Active now',
      'Access',
      'Activity',
      'Guardrails',
    ]);
    expect(pill('Active now').getAttribute('aria-selected')).toBe('true');
    expect(pill('Active now').getAttribute('tabindex')).toBe('0');
    expect(pill('Access').getAttribute('tabindex')).toBe('-1');
  });

  it('ties the panel to its pill and swaps it on click', () => {
    render(<Harness />);
    fireEvent.click(pill('Activity'));
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(pill('Activity').id);
    expect(pill('Activity').getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.textContent).toBe('Body of activity');
  });

  it('moves with the arrow keys, Home and End, and takes focus with it', () => {
    render(<Harness start="access" />);
    const list = screen.getByRole('tablist', { name: 'Phil sections' });
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(pill('Activity').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(pill('Activity'));
    fireEvent.keyDown(list, { key: 'Home' });
    expect(pill('Active now').getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(pill('Guardrails').getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(list, { key: 'a' });
    expect(pill('Guardrails').getAttribute('aria-selected')).toBe('true');
  });
});
