import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import FormsTab from './FormsTab';

const listForProgram = vi.fn();
const setPublished = vi.fn();

vi.mock('@api', () => ({
  programFormsApi: {
    listForProgram: (...args: unknown[]) => listForProgram(...args),
    setPublished: (...args: unknown[]) => setPublished(...args),
  },
}));

const DESCRIPTOR = {
  version: 1 as const,
  title: 'After-school signup',
  description: null,
  confirmationMessage: null,
  reviewNotes: ['Photo consent for minors needs your counsel before publishing.'],
  fields: [
    { key: 'student_name', type: 'short_text' as const, label: 'Student name', required: true },
  ],
};

function form(over: Record<string, unknown> = {}) {
  return {
    id: 'form-1',
    nonprofit_id: 'np-1',
    program_id: 'prog-1',
    title: 'After-school signup',
    description: null,
    form_type: 'program_intake',
    is_active: false,
    allow_anonymous: false,
    collect_email: false,
    confirmation_message: null,
    response_count: 0,
    descriptor: DESCRIPTOR,
    descriptorIssues: [],
    ...over,
  };
}

const PROGRAMS = [{ id: 'prog-1', name: 'Boyle Heights Youth Academy' }] as never;

beforeEach(() => {
  listForProgram.mockReset();
  setPublished.mockReset();
});

describe('FormsTab', () => {
  it('shows a draft as Draft, with no public link', async () => {
    // A link before publishing would imply the form accepts submissions, which
    // the RLS policy would reject anyway.
    listForProgram.mockResolvedValue({ data: [form()], error: null });
    render(<FormsTab programs={PROGRAMS} isFree={false} />);

    await waitFor(() => expect(screen.getByText('Draft')).toBeTruthy());
    expect(screen.queryByText('Copy link')).toBeNull();
    expect(screen.getByRole('button', { name: /Publish/ })).toBeTruthy();
  });

  it('surfaces the generator review notes before anyone publishes', async () => {
    listForProgram.mockResolvedValue({ data: [form()], error: null });
    render(<FormsTab programs={PROGRAMS} isFree={false} />);

    await waitFor(() =>
      expect(screen.getByText(/Photo consent for minors needs your counsel/)).toBeTruthy(),
    );
  });

  it('shows a published form as Open, with a link to share', async () => {
    listForProgram.mockResolvedValue({
      data: [form({ is_active: true, allow_anonymous: true, response_count: 3 })],
      error: null,
    });
    render(<FormsTab programs={PROGRAMS} isFree={false} />);

    await waitFor(() => expect(screen.getByText('Open')).toBeTruthy());
    expect(screen.getByText('Copy link')).toBeTruthy();
    expect(screen.getByText('3 responses')).toBeTruthy();
  });

  it('refuses to offer publish when the questions could not be read', async () => {
    // Publishing a form whose descriptor is unusable would put a broken page
    // behind a public link.
    listForProgram.mockResolvedValue({
      data: [form({ descriptor: null, descriptorIssues: [{ field: 'fields', message: 'bad' }] })],
      error: null,
    });
    render(<FormsTab programs={PROGRAMS} isFree={false} />);

    await waitFor(() => expect(screen.getByText(/could not be read/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Publish/ })).toBeNull();
  });

  it('hides publish from a plan that cannot manage', async () => {
    listForProgram.mockResolvedValue({ data: [form()], error: null });
    render(<FormsTab programs={PROGRAMS} isFree />);

    await waitFor(() => expect(screen.getByText('Draft')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Publish/ })).toBeNull();
  });

  it('says what to do when there are no forms yet', async () => {
    listForProgram.mockResolvedValue({ data: [], error: null });
    render(<FormsTab programs={PROGRAMS} isFree={false} />);

    await waitFor(() => expect(screen.getByText('No forms yet')).toBeTruthy());
  });
});
