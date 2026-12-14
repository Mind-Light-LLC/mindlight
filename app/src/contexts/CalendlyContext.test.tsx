import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MindLightSchedulerProps } from '@features/marketing';

const authSessionMock = vi.fn();
const profileMock = vi.fn();
const schedulerSpy = vi.fn<(props: MindLightSchedulerProps) => void>();
const prefetchAvailabilitySpy = vi.fn<(url: string) => Promise<void>>();

vi.mock('./AuthContext', () => ({
  useAuthSession: () => authSessionMock(),
}));

vi.mock('./UserProfileContext', () => ({
  useProfile: () => profileMock(),
}));

vi.mock('@features/marketing', () => ({
  prefetchScheduleAvailability: (url: string) => prefetchAvailabilitySpy(url),
  MindLightScheduler: (props: MindLightSchedulerProps) => {
    schedulerSpy(props);
    return (
      <div data-testid="mock-mindlight-scheduler">
        <span>{props.calendlyUrl}</span>
        <span>{props.defaultName}</span>
        <span>{props.defaultEmail}</span>
        {props.onClose && (
          <button type="button" onClick={props.onClose}>
            Done scheduling
          </button>
        )}
      </div>
    );
  },
}));

import { CalendlyProvider, resetCalendlyPreloadForTests, useCalendly } from './CalendlyContext';

const TriggerHarness = () => {
  const { openCalendly, prefetchCalendly, isOpen } = useCalendly();
  return (
    <div>
      <span data-testid="open-flag">{String(isOpen)}</span>
      <button
        type="button"
        onPointerEnter={prefetchCalendly}
        onFocus={prefetchCalendly}
        onClick={openCalendly}
      >
        Schedule a meeting CTA
      </button>
    </div>
  );
};

describe('CalendlyContext', () => {
  beforeEach(() => {
    resetCalendlyPreloadForTests();
    schedulerSpy.mockReset();
    prefetchAvailabilitySpy.mockReset();
    prefetchAvailabilitySpy.mockResolvedValue(undefined);
    authSessionMock.mockReturnValue({
      user: {
        email: 'jordan@bayareaorg.org',
        user_metadata: { full_name: 'Jordan Meta' },
      },
    });
    profileMock.mockReturnValue({
      profile: {
        full_name: 'Jordan Rivera',
      },
    });
  });

  it('throws when useCalendly is called outside CalendlyProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<TriggerHarness />)).toThrow(
      'useCalendly must be used inside CalendlyProvider',
    );
    spy.mockRestore();
  });

  it('opens the modal with "Schedule a meeting", unified URL, and signed-in defaults', async () => {
    render(
      <CalendlyProvider>
        <TriggerHarness />
      </CalendlyProvider>,
    );

    expect(screen.getByTestId('open-flag')).toHaveTextContent('false');
    fireEvent.click(screen.getByRole('button', { name: 'Schedule a meeting CTA' }));
    expect(screen.getByTestId('open-flag')).toHaveTextContent('true');

    expect(await screen.findByText('Schedule a meeting')).toBeInTheDocument();
    expect(await screen.findByTestId('mock-mindlight-scheduler')).toBeInTheDocument();

    expect(schedulerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        calendlyUrl: 'https://calendly.com/dishant-mindlight/30min',
        tone: 'night',
        hideHeader: true,
        defaultName: 'Jordan Rivera',
        defaultEmail: 'jordan@bayareaorg.org',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Done scheduling' }));
    expect(screen.getByTestId('open-flag')).toHaveTextContent('false');
  });

  it('preloads the scheduler bridge and availability on pointer intent so click renders with zero Suspense skeleton', async () => {
    render(
      <CalendlyProvider>
        <TriggerHarness />
      </CalendlyProvider>,
    );

    const cta = screen.getByRole('button', { name: 'Schedule a meeting CTA' });
    fireEvent.pointerEnter(cta);

    await vi.waitFor(() => {
      expect(prefetchAvailabilitySpy).toHaveBeenCalledWith(
        'https://calendly.com/dishant-mindlight/30min',
      );
    });

    fireEvent.click(cta);

    expect(screen.queryByLabelText('Loading meeting scheduler')).not.toBeInTheDocument();
    expect(screen.getByTestId('mock-mindlight-scheduler')).toBeInTheDocument();
  });

  it('warms scheduler chunk and availability during browser idle when warmOnIdle is enabled', async () => {
    let idleCb: (() => void) | null = null;
    const cancelIdleSpy = vi.fn();
    vi.stubGlobal(
      'requestIdleCallback',
      vi.fn((cb: () => void) => {
        idleCb = cb;
        return 42;
      }),
    );
    vi.stubGlobal('cancelIdleCallback', cancelIdleSpy);

    const { unmount } = render(
      <CalendlyProvider warmOnIdle>
        <TriggerHarness />
      </CalendlyProvider>,
    );

    expect(idleCb).not.toBeNull();
    idleCb?.();

    await vi.waitFor(() => {
      expect(prefetchAvailabilitySpy).toHaveBeenCalledWith(
        'https://calendly.com/dishant-mindlight/30min',
      );
    });

    unmount();
    expect(cancelIdleSpy).toHaveBeenCalledWith(42);
    vi.unstubAllGlobals();
  });
});
