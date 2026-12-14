import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  V8Axis,
  V8Meters,
  V8Mini,
  V8Number,
  V8People,
  V8Pill,
  V8Ring,
  V8Strip,
  V8Table,
  V8TitleStat,
  V8WaitingTools,
  v8Faces,
  v8Initials,
  v8K,
  v8Usd,
} from './v8Parts';

describe('v8Parts', () => {
  it('formats USD, compact K, and initials cleanly', () => {
    expect(v8Usd(128450)).toBe('$128,450');
    expect(v8K(14.5)).toBe('$14.5K');
    expect(v8K(20)).toBe('$20K');
    expect(v8Initials('Maya Lin')).toBe('ML');
  });

  it('renders V8Number, V8Pill, V8Axis, V8Mini, V8Ring, and V8Strip', () => {
    render(
      <div>
        <V8Number v={4.2} f="d1" u="months" x />
        <V8Pill ok>Ready</V8Pill>
        <V8Axis a={['Q1', 'Q2', 'Q3']} />
        <V8Mini rows={[['Cash on hand', '$84,200']]} />
        <V8Ring v={72} />
        <V8Strip parts={[[3, 'var(--wg-s0)']]} h={8} />
      </div>,
    );
    expect(screen.getByText('4.2')).toBeInTheDocument();
    expect(screen.getByText('4.2').parentElement).not.toHaveAttribute('data-zero');
    expect(screen.getByText('months')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByText('Cash on hand')).toBeInTheDocument();
    expect(screen.getByText('$84,200')).toBeInTheDocument();
  });

  it('marks a confirmed zero so it does not take the display figure', () => {
    render(<V8Number v={0} f="int" />);
    expect(screen.getByText('0').parentElement).toHaveAttribute('data-zero', 'true');
  });

  it('renders V8Table, V8People, V8Meters, and V8WaitingTools', () => {
    render(
      <div>
        <V8Table
          tpl="1fr auto"
          head={['Grant', 'Due']}
          rows={[
            ['Alder Creek', 'Dec 1'],
            ['Bayline Fund', 'Dec 15'],
          ]}
          max={1}
        />
        <V8People list={[['Maya Lin', 'Board chair', 'Today']]} max={1} />
        <V8Meters rows={[['After-School Studio', 18, 20, '2 open']]} notes />
        <V8WaitingTools
          title="Connect your bank to see runway"
          detail="Live cash and spend appear once linked."
          tools={[
            { key: 'bank', mark: 'B', color: '#111827', label: 'Your bank', connected: false },
            { key: 'qb', mark: 'QB', color: '#2CA01C', label: 'QuickBooks', connected: true },
          ]}
        />
      </div>,
    );
    expect(screen.getByText('Alder Creek')).toBeInTheDocument();
    expect(screen.getByText('and 1 more')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('18 of 20')).toBeInTheDocument();
    expect(screen.getByText('Connect your bank to see runway')).toBeInTheDocument();
    expect(screen.getByText('QuickBooks')).toBeInTheDocument();
  });

  it('keeps V8Mini labels inspectable and guards v8Faces against hero-number column collisions', () => {
    const longLabel = 'Board-Designated Survivor Housing & Emergency Reserve (...3109)';
    render(<V8Mini rows={[[longLabel, '$410,000']]} />);
    expect(screen.getByText(longLabel)).toHaveAttribute('title', longLabel);

    const css = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), 'v8Faces.module.css'),
      'utf8',
    );
    expect(css).toMatch(/\.hdSplit\s*\{[^}]*grid-template-columns:/s);
    expect(css).toMatch(/\.mini\s*\{[^}]*min-width:\s*0;/s);
    expect(css).toMatch(/\.mini\s+span\s*\{[^}]*text-overflow:\s*ellipsis;/s);
    expect(css).toMatch(/\.nx\s*\{[^}]*clamp\([^)]*cqi/s);
  });

  it('supports V8Pill tone, icon, and size while keeping default warn and ok unchanged', () => {
    render(
      <div>
        <V8Pill>Default warn</V8Pill>
        <V8Pill ok>Legacy ok</V8Pill>
        <V8Pill ok tone="quiet" size="sm" icon={<span data-testid="pill-ico">*</span>}>
          Locked
        </V8Pill>
        <V8Pill tone="accent">Assigned</V8Pill>
      </div>,
    );
    expect(screen.getByText('Default warn').className).toBe(v8Faces.pl);
    expect(screen.getByText('Legacy ok').className).toBe(`${v8Faces.pl} ${v8Faces.plOk}`);
    const locked = screen.getByText('Locked');
    expect(locked.className).toContain(v8Faces.plQuiet);
    expect(locked.className).toContain(v8Faces.plSm);
    expect(screen.getByTestId('pill-ico').parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Assigned').className).toContain(v8Faces.plAccent);
  });

  it('supports optional unit on V8TitleStat while keeping default unchanged', () => {
    const { container } = render(
      <div>
        <V8TitleStat>42</V8TitleStat>
        <V8TitleStat unit="of 60 households">38</V8TitleStat>
      </div>,
    );
    expect(container.querySelectorAll(`.${v8Faces.ntUnit}`)).toHaveLength(1);
    expect(screen.getByText('of 60 households')).toBeInTheDocument();
  });

  it('supports V8Table ReactNode cells, align, hideHead, and warn', () => {
    render(
      <V8Table
        tpl="1fr auto auto"
        head={['Item', 'Value', 'Action']}
        align={['start', 'end', 'end']}
        hideHead={[2]}
        warn={(r, c) => r === 0 && c === 1}
        rows={[
          [
            'Gala ticket',
            '$250',
            <button key="b" type="button">
              Edit
            </button>,
          ],
        ]}
      />,
    );
    expect(screen.getByText('Action').className).toContain('srOnly');
    expect(screen.getByText('Value').className).toContain('cellEnd');
    expect(screen.getByText('$250').className).toContain('cellWarn');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('supports V8Meters custom valueText, pace tick with axis, and bare rows', () => {
    const { container } = render(
      <div>
        <V8Meters
          rows={[['Allocation', 56, 100, '', '$612,000 of $1,100,000']]}
          pace={{ at: 0.645, start: 'Dec 1', label: 'Pace: 16,130 lb', end: 'Dec 31' }}
        />
        <V8Meters rows={[['', 64, 100, '']]} />
      </div>,
    );
    expect(screen.getByText('$612,000 of $1,100,000')).toBeInTheDocument();
    expect(screen.getByText('Dec 1')).toBeInTheDocument();
    expect(screen.getByText('Pace: 16,130 lb')).toBeInTheDocument();
    expect(screen.getByText('Dec 31')).toBeInTheDocument();
    const paceTick = container.querySelector(`.${v8Faces.pace}`) as HTMLElement | null;
    expect(paceTick?.style.left).toBe('64.5%');
    expect(screen.queryByText('64 of 100')).toBeNull();
  });
});
