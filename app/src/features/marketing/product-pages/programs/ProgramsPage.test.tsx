import { fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProgramsPage from './ProgramsPage';

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <ProgramsPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const setReducedMotion = (matches: boolean) => {
  const matchMedia = (media: string) => ({ matches, media, addEventListener: vi.fn() });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
};

describe('ProgramsPage', () => {
  beforeEach(() => setReducedMotion(true));

  it('renders the hero, both sections and the closing links', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Set up the programs you run and see who each one serves.',
    );
    for (const name of [
      'Log a delivery from a text or a photo out in the field.',
      'Every person enrolled, by program, with a number you can stand behind.',
      'See it on your own programs.',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('link', { name: 'Request a demo' })[0]).toHaveAttribute(
      'href',
      '/request-demo',
    );
  });

  it('picks a program card and names its workspace', () => {
    renderPage();
    expect(screen.getByText('After-school meals:')).toBeInTheDocument();
    const cards = within(screen.getByRole('group', { name: 'Programs' }));
    fireEvent.click(cards.getByRole('button', { name: /Youth mentoring/ }));
    expect(screen.getByText('Youth mentoring:')).toBeInTheDocument();
  });

  it('previews and resets a delivery without claiming a persisted record', () => {
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent(
      'This preview never writes a program record.',
    );
    expect(screen.getByTestId('served')).toHaveTextContent('128');
    expect(screen.queryByText('42 meals · Elm Street stop · Route B')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Preview entry' }));
    expect(screen.getByTestId('served')).toHaveTextContent('167');
    expect(screen.getByText('42 meals · Elm Street stop · Route B')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Example added' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('No program record was saved.');
    fireEvent.click(screen.getByRole('button', { name: 'Reset the demo' }));
    expect(screen.getByTestId('served')).toHaveTextContent('128');
  });

  it('filters the enrolled table by program and redraws the active share', () => {
    renderPage();
    const table = () => within(screen.getByRole('table'));
    expect(table().getAllByRole('row')).toHaveLength(8);
    expect(screen.getByRole('img', { name: '4 of 7 active' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Home delivery routes' }));
    expect(table().getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('img', { name: '2 of 2 active' })).toBeInTheDocument();
    expect(screen.getByText('Home delivery routes', { selector: 'div' })).toBeInTheDocument();
  });

  it('keeps unsupported workspace actions as example copy, outside the tab order', () => {
    renderPage();
    for (const name of [
      'Workspaces',
      'Templates',
      'Browse templates',
      'Create program',
      'Canvas',
      'Records',
      'Campaigns',
      'Finances',
      'Open program workspace',
      'Import beneficiaries',
    ]) {
      expect(screen.queryByRole('button', { name, exact: true })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByText('Example entry based on the sample message.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Preview a delivery entry' })).toHaveAttribute(
      'href',
      '#field',
    );
  });

  it('shows a zero-active example accurately and returns to the full roster', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Youth mentoring', exact: true }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('img', { name: '0 of 2 active' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All', exact: true }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(8);
    expect(screen.getByRole('img', { name: '4 of 7 active' })).toBeInTheDocument();
  });
});
