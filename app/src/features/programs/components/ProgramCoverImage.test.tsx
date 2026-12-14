import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { ProgramCoverImage } from './ProgramCoverImage';
import { programCategoryGlyph } from './programCategoryGlyph';

const ACCENT = '#059669';

describe('ProgramCoverImage', () => {
  it('renders the image when a usable URL is present', () => {
    render(
      <ProgramCoverImage
        coverImageUrl="https://example.com/cover.webp"
        category="food"
        name="Community Food Pantry"
        accentHex={ACCENT}
      />,
    );
    const tile = screen.getByTestId('program-cover-image');
    expect(tile.getAttribute('data-cover-state')).toBe('image');
    const img = screen.getByAltText('Community Food Pantry cover') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://example.com/cover.webp');
  });

  it('renders the glyph fallback when the URL is absent', () => {
    render(<ProgramCoverImage coverImageUrl={null} category="education" accentHex={ACCENT} />);
    expect(screen.getByTestId('program-cover-image').getAttribute('data-cover-state')).toBe(
      'fallback',
    );
  });

  it('renders the glyph fallback when the URL is malformed', () => {
    render(<ProgramCoverImage coverImageUrl="not a url" category="health" accentHex={ACCENT} />);
    expect(screen.getByTestId('program-cover-image').getAttribute('data-cover-state')).toBe(
      'fallback',
    );
  });

  it('swaps to the fallback when the image fails to load', () => {
    render(
      <ProgramCoverImage
        coverImageUrl="https://example.com/dead.webp"
        category="housing"
        name="Housing"
        accentHex={ACCENT}
      />,
    );
    const img = screen.getByAltText('Housing cover');
    fireEvent.error(img);
    expect(screen.getByTestId('program-cover-image').getAttribute('data-cover-state')).toBe(
      'fallback',
    );
  });

  it('falls back to the default glyph on an unknown category without crashing', () => {
    expect(() =>
      render(
        <ProgramCoverImage
          coverImageUrl={null}
          category="not-a-real-category"
          accentHex={ACCENT}
        />,
      ),
    ).not.toThrow();
    expect(screen.getByTestId('program-cover-image').getAttribute('data-cover-state')).toBe(
      'fallback',
    );
  });

  it('does not throw on an empty category or a junk color', () => {
    expect(() =>
      render(
        <ProgramCoverImage coverImageUrl={null} category="" color="{{junk}}" accentHex={ACCENT} />,
      ),
    ).not.toThrow();
  });

  it('renders both the card and hero variants', () => {
    const { unmount } = render(
      <ProgramCoverImage coverImageUrl={null} category="arts" variant="card" accentHex={ACCENT} />,
    );
    expect(screen.getByTestId('program-cover-image')).toBeTruthy();
    unmount();
    render(
      <ProgramCoverImage coverImageUrl={null} category="arts" variant="hero" accentHex={ACCENT} />,
    );
    expect(screen.getByTestId('program-cover-image')).toBeTruthy();
  });
});

describe('programCategoryGlyph', () => {
  it('maps a known category to a glyph and stop', () => {
    const g = programCategoryGlyph('food');
    expect(g.Icon).toBeTruthy();
    expect(g.stop).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('returns the default glyph for unknown, empty, or null categories', () => {
    const fallback = programCategoryGlyph('unknown-xyz');
    expect(programCategoryGlyph('').Icon).toBe(fallback.Icon);
    expect(programCategoryGlyph(null).Icon).toBe(fallback.Icon);
    expect(programCategoryGlyph(undefined).Icon).toBe(fallback.Icon);
  });

  it('is case-insensitive', () => {
    expect(programCategoryGlyph('FOOD').Icon).toBe(programCategoryGlyph('food').Icon);
  });
});
