import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import LegalAssentCheckbox from './LegalAssentCheckbox';

const renderBox = (props: Partial<React.ComponentProps<typeof LegalAssentCheckbox>> = {}) =>
  render(
    <MemoryRouter>
      <LegalAssentCheckbox checked={false} onChange={vi.fn()} {...props} />
    </MemoryRouter>,
  );

describe('LegalAssentCheckbox', () => {
  it('starts unchecked, so acceptance is always an affirmative act', () => {
    renderBox();
    const box = screen.getByTestId('legal-assent-checkbox') as HTMLInputElement;
    expect(box.checked).toBe(false);
  });

  it('reports the change so the form can gate submission on it', () => {
    const onChange = vi.fn();
    renderBox({ onChange });
    fireEvent.click(screen.getByTestId('legal-assent-checkbox'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('links the Privacy Policy to the policy, not the marketing page', () => {
    // Regression guard. /privacy renders PrivacyStandardsPage (marketing); the
    // policy itself is at /privacy-policy. The signup footer pointed the words
    // "Privacy Policy" at /privacy for as long as both routes existed, so
    // anyone following the link never reached the document they were agreeing
    // to.
    renderBox();
    expect(screen.getByRole('link', { name: /privacy policy/i }).getAttribute('href')).toBe(
      '/privacy-policy',
    );
  });

  it('links the Terms to the Terms page', () => {
    renderBox();
    expect(screen.getByRole('link', { name: /terms of service/i }).getAttribute('href')).toBe(
      '/terms',
    );
  });

  it('opens both documents in a new tab so a half-finished signup survives', () => {
    renderBox();
    for (const name of [/terms of service/i, /privacy policy/i]) {
      const link = screen.getByRole('link', { name });
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    }
  });

  it('surfaces an assertive error only once the form has asked for one', () => {
    const { rerender } = renderBox();
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(
      <MemoryRouter>
        <LegalAssentCheckbox checked={false} onChange={vi.fn()} showError />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert').textContent).toMatch(/accept the terms/i);
  });

  it('gives each mount a distinct input id so two surfaces can coexist', () => {
    const { container } = render(
      <MemoryRouter>
        <LegalAssentCheckbox checked={false} onChange={vi.fn()} idSuffix="a" />
        <LegalAssentCheckbox checked={false} onChange={vi.fn()} idSuffix="b" />
      </MemoryRouter>,
    );
    const ids = Array.from(container.querySelectorAll('input[type="checkbox"]')).map((n) => n.id);
    expect(new Set(ids).size).toBe(2);
  });
});
