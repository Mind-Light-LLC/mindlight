// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import TypingIndicator from './TypingIndicator';
import type { TypingParticipant } from '../../../utils/resolveTypingParticipants';

const ana: TypingParticipant = {
  id: 'user-ana',
  name: 'Ana Reyes',
  avatarSrc: 'https://cdn/ana.webp',
  agent: null,
};

const phil: TypingParticipant = {
  id: 'agent:phil',
  name: 'Phil',
  avatarSrc: null,
  agent: { color: 'var(--ml-color-accent-gold)', initial: 'P' },
};

describe('TypingIndicator', () => {
  it('renders nothing when nobody is typing', () => {
    const { container } = render(<TypingIndicator typists={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("shows the typist's face beside their name", () => {
    const { container } = render(<TypingIndicator typists={[ana]} />);

    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://cdn/ana.webp');
    expect(img?.getAttribute('title')).toBe('Ana Reyes');
    expect(screen.getByText('Ana Reyes is typing')).toBeTruthy();
  });

  it('paints Phil as his mark rather than an <img>, so an agent never wears a face', () => {
    const { container } = render(<TypingIndicator typists={[phil]} />);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('P')).toBeTruthy();
    expect(screen.getByText('Phil is typing')).toBeTruthy();
  });

  it('stacks a teammate and Phil together, in the order given', () => {
    const { container } = render(<TypingIndicator typists={[ana, phil]} />);

    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(screen.getByText('Ana Reyes and Phil are typing')).toBeTruthy();
  });

  it('caps the stack at four faces but keeps the count honest in the label', () => {
    const many: TypingParticipant[] = Array.from({ length: 6 }, (_, i) => ({
      id: `user-${i}`,
      name: `Person ${i}`,
      avatarSrc: `https://cdn/${i}.webp`,
      agent: null,
    }));

    const { container } = render(<TypingIndicator typists={many} />);

    expect(container.querySelectorAll('img')).toHaveLength(4);
    expect(screen.getByText('6 people are typing')).toBeTruthy();
  });

  it('announces itself politely, and hides the decorative faces and dots from readers', () => {
    const { container } = render(<TypingIndicator typists={[ana]} />);

    expect(container.querySelector('[role="status"]')?.getAttribute('aria-live')).toBe('polite');
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('');
  });
});
