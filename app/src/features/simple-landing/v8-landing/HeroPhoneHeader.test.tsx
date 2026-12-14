import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HeroPhoneHeader } from './HeroPhoneHeader';

describe('HeroPhoneHeader', () => {
  it('renders the iOS 18 Messages header with Phil and status time', () => {
    render(<HeroPhoneHeader personName="Maya Lin" />);
    expect(screen.getByText('Phil ›')).toBeInTheDocument();
    expect(screen.getByText('9:41')).toBeInTheDocument();
  });
});
