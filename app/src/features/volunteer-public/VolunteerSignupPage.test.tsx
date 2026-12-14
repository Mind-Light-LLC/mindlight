/**
 * The route T082 was opened against, held to the promise the workspace makes
 * about it: a stranger with no account opens this address and reaches a real
 * way to volunteer, or is told plainly that there is nothing to reach.
 *
 * Since the coordination loop (docs/product/COORDINATION_LOOP.md) the way to
 * volunteer is a proposal through the volunteer-enquiry door, not a mail
 * draft: the form posts with no session, the organization decides, and the
 * page says exactly that. The refusal cases are still the point: a page with
 * nothing on it must not be offered to a crawler, and a failed send offers
 * the published address only when one exists.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';

const track = vi.fn().mockResolvedValue({ data: null, error: null });
const submit = vi.fn();
// '@/api' and '@api' resolve to the same barrel, so one mock carries both the
// page's telemetry and the form's door.
vi.mock('@/api', () => ({
  track: (...args: unknown[]) => track(...args),
  volunteerEnquiryApi: { submit: (...args: unknown[]) => submit(...args) },
}));

let profile: { nonprofit: Record<string, unknown> | null; isLoading: boolean; isError: boolean } = {
  nonprofit: null,
  isLoading: false,
  isError: false,
};

vi.mock('./publicOrgProfile/useDiscoveryProfile', () => ({
  useDiscoveryProfile: () => ({
    nonprofit: profile.nonprofit,
    resolvedId: profile.nonprofit ? 'np-1' : null,
    isLoading: profile.isLoading,
    isError: profile.isError,
  }),
}));

vi.mock('@features/artifacts', () => ({
  resolveOrgTheme: () => ({
    accent: '#7c3aed',
    backgroundCss: '#fff',
    fontHeading: 'Manrope',
    fontBody: 'Manrope',
    scrim: 0.4,
  }),
  onAccentText: () => '#ffffff',
}));

vi.mock('@lib/publicProfileRoutes', () => ({
  slugifyOrgName: (name: string) => (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  buildNonprofitProfileUrl: (ref: string) => `/nonprofit/${ref}`,
}));

import { VolunteerSignupPage } from './VolunteerSignupPage';

const ORG = {
  id: 'np-1',
  name: 'All Peoples',
  contact_email: 'hello@allpeoples.example',
  description: 'A neighbourhood centre in Berkeley.',
};

const PANTRY = {
  id: 'op-1',
  title: 'Saturday food pantry',
  description: 'Hand out groceries with the team.',
  status: 'active',
  city: 'Berkeley',
  state: 'CA',
  start_date: '2026-09-13',
  volunteers_needed: 8,
  volunteers_filled: 2,
  created_at: '2026-09-01T12:00:00Z',
  updated_at: '2026-09-10T12:00:00Z',
};

const fillAndSend = () => {
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Sam Volunteer' } });
  fireEvent.change(screen.getByLabelText('Email they can reply to'), {
    target: { value: 'sam@example.org' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send to the team' }));
};

const renderAt = (path = '/volunteer/all-peoples') =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/volunteer/:orgRef" element={<VolunteerSignupPage />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('an organization with an open role', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    profile = {
      nonprofit: { ...ORG, volunteer_opportunities: [PANTRY] },
      isLoading: false,
      isError: false,
    };
  });

  it('shows the posting to a visitor with no account', () => {
    renderAt();
    expect(screen.getByText('Saturday food pantry')).toBeTruthy();
    expect(screen.getByText('Hand out groceries with the team.')).toBeTruthy();
    expect(screen.getByText(/6 spots open/)).toBeTruthy();
  });

  it('shows who published the posting and when it last changed', () => {
    renderAt();
    expect(screen.getByText(/Published by All Peoples/)).toBeTruthy();
    expect(screen.getByText(/posted .*Sep 1, 2026/)).toBeTruthy();
    expect(screen.getByText(/updated .*Sep 10, 2026/)).toBeTruthy();
  });

  it('renders shift hours, street address, and coordinator contact when present on the posting', () => {
    profile = {
      nonprofit: {
        ...ORG,
        volunteer_opportunities: [
          {
            ...PANTRY,
            address: '450 Paseo Grande',
            zip: '94580',
            recurrence_details: { startTime: '8:00 AM', endTime: '5:00 PM' },
            contact_name: 'Maria Lopez',
            contact_email: 'maria@mindlight.studio',
          },
        ],
      },
      isLoading: false,
      isError: false,
    };
    renderAt();
    expect(screen.getByText(/8:00 AM - 5:00 PM/)).toBeTruthy();
    expect(screen.getByText(/450 Paseo Grande, Berkeley, CA, 94580/)).toBeTruthy();
    expect(screen.getByText(/Maria Lopez \(maria@mindlight\.studio\)/)).toBeTruthy();
  });

  it('opens the proposal form instead of a mail draft, and records that', () => {
    renderAt();
    expect(screen.queryByRole('link', { name: /Email the team/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ask to help with this' }));
    expect(
      screen.getByRole('form', { name: /Ask to help with Saturday food pantry/ }),
    ).toBeTruthy();
    expect(track).toHaveBeenCalledWith('volunteer_enquiry_started', {
      nonprofit_id: 'np-1',
      opportunity_id: 'op-1',
    });
  });

  it('posts the proposal through the door and repeats the door own sentence', async () => {
    submit.mockResolvedValueOnce({
      data: {
        accepted: true,
        enquiryId: 'enq-1',
        organizationName: 'All Peoples',
        sentence:
          'Sent to All Peoples. They decide who joins, and you will hear from them by email.',
      },
      error: null,
    });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Ask to help with this' }));
    fillAndSend();
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(screen.getByRole('status').textContent).toContain('They decide who joins');
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-1',
        opportunityId: 'op-1',
        name: 'Sam Volunteer',
        email: 'sam@example.org',
      }),
    );
    expect(track).toHaveBeenCalledWith('volunteer_enquiry_submitted', {
      nonprofit_id: 'np-1',
      opportunity_id: 'op-1',
      enquiry_id: 'enq-1',
    });
  });

  it('shows the door refusal and offers the published address as a fallback', async () => {
    submit.mockResolvedValueOnce({
      data: null,
      error: new Error('This posting is no longer open.'),
    });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Ask to help with this' }));
    fillAndSend();
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('alert').textContent).toContain('This posting is no longer open.');
    const fallback = screen.getByRole('link', { name: 'hello@allpeoples.example' });
    expect(fallback.getAttribute('href')).toBe('mailto:hello@allpeoples.example');
    expect(track).not.toHaveBeenCalledWith('volunteer_enquiry_submitted', expect.anything());
  });

  it('records a page view once the organization resolves', () => {
    renderAt();
    expect(track).toHaveBeenCalledWith('volunteer_page_view', {
      nonprofit_id: 'np-1',
      embed: false,
    });
  });

  it('drops the header in an embed so it sits inside the org own page', () => {
    renderAt('/volunteer/all-peoples?embed=1');
    expect(screen.queryByText('Volunteer with')).toBeNull();
    // The listing itself is the whole point of the embed and stays.
    expect(screen.getByText('Saturday food pantry')).toBeTruthy();
  });
});

describe('the refusal cases', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it('still takes a proposal when nobody published a contact address, with no fallback', async () => {
    profile = {
      nonprofit: { id: 'np-1', name: 'All Peoples', volunteer_opportunities: [PANTRY] },
      isLoading: false,
      isError: false,
    };
    submit.mockResolvedValueOnce({ data: null, error: new Error('Rate limit exceeded') });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Ask to help with this' }));
    fillAndSend();
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.queryByRole('link', { name: /@/ })).toBeNull();
  });

  it('says there is nothing open rather than showing an empty list', () => {
    profile = {
      nonprofit: { ...ORG, volunteer_opportunities: [] },
      isLoading: false,
      isError: false,
    };
    renderAt();
    expect(screen.getByText('No open volunteer roles right now')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ask to help/ })).toBeNull();
  });

  it('sends an unresolvable link to a not-found page, not a blank one', () => {
    profile = { nonprofit: null, isLoading: false, isError: true };
    renderAt('/volunteer/nope');
    expect(screen.getByText('Organization not found')).toBeTruthy();
    expect(track).not.toHaveBeenCalled();
  });

  it('does not claim a view while the fetch is still in flight', () => {
    profile = { nonprofit: null, isLoading: true, isError: false };
    renderAt();
    expect(screen.getByText('LOADING…')).toBeTruthy();
    expect(track).not.toHaveBeenCalled();
  });
});
