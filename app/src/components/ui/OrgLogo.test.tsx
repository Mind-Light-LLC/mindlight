import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OrgLogo, orgMonogram } from './OrgLogo';

describe('orgMonogram', () => {
  it('takes the first character, uppercased', () => {
    expect(orgMonogram('All Peoples Community Center')).toBe('A');
    expect(orgMonogram('mind light')).toBe('M');
  });

  it('ignores leading whitespace', () => {
    expect(orgMonogram('   Habitat')).toBe('H');
  });

  it('falls back to ? when there is no name', () => {
    expect(orgMonogram(null)).toBe('?');
    expect(orgMonogram(undefined)).toBe('?');
    expect(orgMonogram('   ')).toBe('?');
  });

  it('keeps a non-BMP first character whole', () => {
    // charAt(0) would return half a surrogate pair and render a replacement box.
    expect(orgMonogram('🌱 Green Futures')).toBe('🌱');
  });
});

describe('OrgLogo', () => {
  it('renders the image when a src is given', () => {
    render(<OrgLogo src="https://example.org/logo.png" name="All Peoples" />);
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.org/logo.png');
  });

  it('renders the monogram when src is null or empty', () => {
    const { rerender } = render(<OrgLogo src={null} name="All Peoples" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();

    rerender(<OrgLogo src="   " name="All Peoples" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  // The regression this component exists for: a URL that is present but dead
  // used to render the browser's broken-image glyph, because every caller chose
  // its fallback on `logoUrl == null` alone.
  it('swaps to the monogram when the image fails to load', () => {
    render(<OrgLogo src="https://allpeoplescc.org/logo.png" name="All Peoples" />);
    fireEvent.error(screen.getByRole('img'));

    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('retries when pointed at a different URL after a failure', () => {
    const { rerender } = render(<OrgLogo src="https://dead.example/logo.png" name="All Peoples" />);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).toBeNull();

    rerender(<OrgLogo src="https://live.example/logo.png" name="All Peoples" />);
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://live.example/logo.png');
  });

  it('stays on the monogram while the failed URL is unchanged', () => {
    const { rerender } = render(<OrgLogo src="https://dead.example/logo.png" name="All Peoples" />);
    fireEvent.error(screen.getByRole('img'));

    rerender(<OrgLogo src="https://dead.example/logo.png" name="All Peoples" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('uses the org name as alt text, and an explicit alt when given', () => {
    const { rerender } = render(<OrgLogo src="https://example.org/l.png" name="All Peoples" />);
    expect(screen.getByRole('img')).toHaveAttribute('alt', 'All Peoples');

    rerender(<OrgLogo src="https://example.org/l.png" name="All Peoples" alt="Workspace logo" />);
    expect(screen.getByRole('img')).toHaveAttribute('alt', 'Workspace logo');
  });

  it('styles the monogram with fallbackClassName when one is given', () => {
    const { container } = render(
      <OrgLogo src={null} name="All Peoples" className="img" fallbackClassName="mono" />,
    );
    expect(container.querySelector('span')).toHaveClass('mono');
  });

  // The image class carries object-fit and sizing that would be wrong on a
  // letter, so it must not leak onto the monogram.
  it('does not put the image className on the monogram', () => {
    const { container } = render(<OrgLogo src={null} name="All Peoples" className="mark" />);
    expect(container.querySelector('span')).not.toHaveClass('mark');
  });

  it('does not put the image style on the monogram', () => {
    const { container } = render(
      <OrgLogo src={null} name="All Peoples" style={{ objectFit: 'cover', width: '100%' }} />,
    );
    expect(container.querySelector('span')?.getAttribute('style')).toBeFalsy();
  });

  it('renders a custom fallback instead of the monogram', () => {
    render(<OrgLogo src={null} name="All Peoples" fallback="AP" />);
    expect(screen.getByText('AP')).toBeInTheDocument();
    expect(screen.queryByText('A')).toBeNull();
  });

  it('renders nothing when the fallback is explicitly null', () => {
    const { container } = render(<OrgLogo src={null} name="All Peoples" fallback={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when a dead URL has an explicitly null fallback', () => {
    const { container } = render(
      <OrgLogo src="https://dead.example/l.png" name="All Peoples" fallback={null} />,
    );
    fireEvent.error(screen.getByRole('img'));
    expect(container).toBeEmptyDOMElement();
  });

  // Callers whose surrounding copy makes a claim about the logo need to know,
  // so the settings row can stop saying "Logo set" over a dead image.
  it('reports the URL that failed through onLoadError', () => {
    const onLoadError = vi.fn();
    render(
      <OrgLogo src="https://dead.example/l.png" name="All Peoples" onLoadError={onLoadError} />,
    );
    fireEvent.error(screen.getByRole('img'));

    expect(onLoadError).toHaveBeenCalledWith('https://dead.example/l.png');
  });

  it('does not call onLoadError when the image loads', () => {
    const onLoadError = vi.fn();
    render(<OrgLogo src="https://live.example/l.png" onLoadError={onLoadError} />);
    expect(onLoadError).not.toHaveBeenCalled();
  });
});
