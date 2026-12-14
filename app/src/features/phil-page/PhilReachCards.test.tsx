import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildDoors, buildReachGroups } from './philPageModel';
import type { ChannelUsage } from './philPageNow';
import { DoorsCard, ReachGroupCards } from './PhilReachCards';

const now = new Date(2026, 10, 13, 21, 0);
const tileOf = (id: string) => document.querySelector(`[data-door="${id}"]`) as HTMLElement;
const groupOf = (id: string) => document.querySelector(`[data-group="${id}"]`) as HTMLElement;
const unavailable: ChannelUsage = { kind: 'unavailable' };

describe('DoorsCard', () => {
  it('shows every door Phil has, with its state, and no Slack door', () => {
    render(
      <DoorsCard
        doors={buildDoors({ textOnPlan: true, agentAccess: true, agentKeys: 2 })}
        usage={unavailable}
        now={now}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Where Phil is active' })).toBeTruthy();
    expect(within(tileOf('workspace')).getByText('On')).toBeTruthy();
    expect(within(tileOf('imessage')).getByText('On')).toBeTruthy();
    expect(within(tileOf('text')).getByText('On')).toBeTruthy();
    expect(tileOf('agents').textContent).toContain('2 keys connected.');
    expect(screen.queryByText(/Slack/)).toBeNull();
  });

  it('says what blocks a door, and never shows an unread door as off', () => {
    const { unmount } = render(
      <DoorsCard
        doors={buildDoors({ textOnPlan: false, agentAccess: false, agentKeys: null })}
        usage={unavailable}
        now={now}
      />,
    );
    expect(within(tileOf('text')).getByText('Not on your plan')).toBeTruthy();
    expect(within(tileOf('agents')).getByText('Off')).toBeTruthy();
    unmount();
    render(
      <DoorsCard
        doors={buildDoors({ textOnPlan: null, agentAccess: null, agentKeys: null })}
        usage={unavailable}
        now={now}
      />,
    );
    expect(within(tileOf('text')).getAllByText('No data yet').length).toBeGreaterThan(0);
    expect(tileOf('agents').querySelector('[data-tone]')?.getAttribute('data-tone')).toBe(
      'unknown',
    );
  });

  it('says when each door was last used, and "No data yet" until that read answers', () => {
    const doors = buildDoors({ textOnPlan: true, agentAccess: true, agentKeys: 0 });
    const { unmount } = render(<DoorsCard doors={doors} usage={unavailable} now={now} />);
    expect(screen.getByTestId('phil-door-last-workspace').textContent).toBe('No data yet');
    expect(screen.queryByText(/No turns yet/)).toBeNull();
    unmount();
    render(
      <DoorsCard
        doors={doors}
        usage={{
          kind: 'ready',
          lastByChannel: { web: new Date(2026, 10, 13, 20, 12).toISOString() },
        }}
        now={now}
      />,
    );
    expect(screen.getByTestId('phil-door-last-workspace').textContent).toMatch(
      /^Last used 8:12\sPM$/,
    );
    expect(screen.getByTestId('phil-door-last-imessage').textContent).toBe('No turns yet');
  });
});

describe('ReachGroupCards', () => {
  it('counts staff, routes field crew per program, and shows supporters as not connected', () => {
    render(
      <ReachGroupCards groups={buildReachGroups(14, true)} selected="staff" onSelect={vi.fn()} />,
    );
    expect(within(groupOf('staff')).getByText('14 people')).toBeTruthy();
    expect(within(groupOf('staff')).getByText('WhatsApp')).toBeTruthy();
    expect(within(groupOf('field')).getByText('Set up per program')).toBeTruthy();
    expect(within(groupOf('field')).getByText('Field line')).toBeTruthy();
    expect(within(groupOf('supporters')).getByText('Not connected')).toBeTruthy();
  });

  it('says "No data yet" when the team has not loaded, never zero people', () => {
    render(
      <ReachGroupCards
        groups={buildReachGroups(null, false)}
        selected="staff"
        onSelect={vi.fn()}
      />,
    );
    expect(within(groupOf('staff')).getByText('No data yet')).toBeTruthy();
    expect(within(groupOf('staff')).queryByText('SMS')).toBeNull();
    expect(screen.queryByText('0 people')).toBeNull();
  });

  it('makes each group a pressable card that names the group it opens', () => {
    const onSelect = vi.fn();
    render(
      <ReachGroupCards groups={buildReachGroups(3, true)} selected="staff" onSelect={onSelect} />,
    );
    const staff = within(groupOf('staff')).getByRole('button');
    const field = within(groupOf('field')).getByRole('button');
    expect(staff.getAttribute('aria-pressed')).toBe('true');
    expect(field.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(field);
    expect(onSelect).toHaveBeenCalledWith('field');
  });
});
