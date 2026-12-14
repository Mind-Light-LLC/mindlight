import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BringAnything, openBringAnything } from './BringAnything';

describe('BringAnything', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('dispatches open-phil event with default prompt or spec prompt', () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    openBringAnything();
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    const firstEvent = dispatchSpy.mock.calls[0]?.[0] as CustomEvent<{
      prompt: string;
      modeKey: string;
      sourceContext: string;
    }>;
    expect(firstEvent.type).toBe('open-phil');
    expect(firstEvent.detail.sourceContext).toBe('integrations:bring-anything');

    openBringAnything({
      key: 'submittable',
      name: 'Submittable',
      add: 'Export your submissions CSV.',
      category: 'grants',
      connectionKind: 'import',
      summary: 'Grants portal',
    });
    const secondEvent = dispatchSpy.mock.calls[1]?.[0] as CustomEvent<{
      prompt: string;
      modeKey: string;
      sourceContext: string;
    }>;
    expect(secondEvent.detail.sourceContext).toBe('integrations:submittable');
    expect(secondEvent.detail.prompt).toContain('Submittable');
  });

  it('renders Bring your data and optional Map tool or export button', () => {
    const onOpenBridge = vi.fn();
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    render(<BringAnything onOpenBridge={onOpenBridge} />);

    fireEvent.click(screen.getByRole('button', { name: /Map tool or export/i }));
    expect(onOpenBridge).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Bring your data/i }));
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });
});
