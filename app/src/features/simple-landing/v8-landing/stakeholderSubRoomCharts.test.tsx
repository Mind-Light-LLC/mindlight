import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderCompactCardChart, roomCardPageForAccent } from './stakeholderSubRoomCharts';

describe('stakeholderSubRoomCharts', () => {
  it('maps quoted rail accents to matching V8 chrome CardPages including orange Committees', () => {
    expect(roomCardPageForAccent('#d97706')).toBe('events');
    expect(roomCardPageForAccent('#ea580c')).toBe('events');
    expect(roomCardPageForAccent('#059669')).toBe('finances');
    expect(roomCardPageForAccent('#7c3aed')).toBe('grants');
    expect(roomCardPageForAccent('#2563eb')).toBe('campaigns');
    expect(roomCardPageForAccent('#0d9488')).toBe('programs');
    expect(roomCardPageForAccent('#db2777')).toBe('donors');
    expect(roomCardPageForAccent('#b4820a')).toBe('home');
  });

  it('renders diverse chart kinds cleanly', () => {
    const { container } = render(
      <div>
        {renderCompactCardChart({ kind: 'battery', months: 6.4, label: 'Runway' })}
        {renderCompactCardChart({
          kind: 'mini',
          rows: [['Status', 'Verified']],
        })}
      </div>,
    );
    expect(container.textContent).toContain('Verified');
  });
});
