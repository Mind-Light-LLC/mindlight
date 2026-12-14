import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { i18n } from '@/i18n';
import { jurisdictionFactsFor, UNITED_STATES_FACTS } from '@lib/jurisdictionFacts';
import { TodayHero } from './TodayHero';
import type { GreetingTimeKey } from '../greeting';
import type { TodayFactsModel } from './todayModel';

const empty: TodayFactsModel = {
  programCount: 0,
  campaignCount: 0,
  openGrantsCount: 0,
  draftGrantsCount: 0,
  donationsConnected: false,
  donationsTotalLabel: null,
  jurisdiction: UNITED_STATES_FACTS,
};

function renderHero(
  facts: Partial<TodayFactsModel>,
  attentionCount = 0,
  timeOfDay: GreetingTimeKey = 'morning',
) {
  render(
    <TodayHero
      timeOfDay={timeOfDay}
      formattedDate="SUNDAY, JULY 26"
      firstName="Dishant"
      facts={{ ...empty, ...facts }}
      attentionCount={attentionCount}
      setActiveTab={vi.fn()}
    />,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

afterAll(async () => {
  await i18n.changeLanguage('en');
});

describe('TodayHero lede', () => {
  it('never claims the viewer is caught up while work is waiting on them', () => {
    renderHero({ programCount: 2 }, 3);

    expect(screen.queryByText(/all caught up/i)).not.toBeInTheDocument();
    expect(screen.getByText(/3 things need you/i)).toBeInTheDocument();
  });

  it('invites setup instead of reciting zeros on an unstarted workspace', () => {
    renderHero({});

    // The zeros are the whole failure mode: an empty org must not be told
    // "0 programs are live" on the first screen after login.
    expect(screen.queryByText(/\b0 program/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\b0 campaign/)).not.toBeInTheDocument();
    expect(screen.queryByText(/all caught up/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Your workspace is ready/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'programs' })).toBeInTheDocument();
  });

  it('recites only the figures that have something in them', () => {
    renderHero({ programCount: 3, campaignCount: 0, openGrantsCount: 2 });

    expect(screen.getByRole('button', { name: '3 programs' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2 grant opportunities' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /campaign/ })).not.toBeInTheDocument();
    expect(screen.getByText(/all caught up/i)).toBeInTheDocument();
  });

  it('keeps singular agreement on a single program', () => {
    renderHero({ programCount: 1 });

    expect(screen.getByRole('button', { name: '1 program' })).toBeInTheDocument();
    expect(screen.getByText(/is live/)).toBeInTheDocument();
  });

  it('still promises the one-step connect where we operate the rail', () => {
    renderHero({ programCount: 2 });

    expect(screen.getByText(/Donations aren’t connected yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'One step' })).toBeInTheDocument();
  });

  it('drops the one-step promise where there is no rail to connect', () => {
    // "One step, and every gift lands in your finances on its own" is only true
    // where we are the merchant of record. For a held rail there is no step.
    renderHero({ programCount: 2, jurisdiction: jurisdictionFactsFor({ country: 'CA' }) });

    expect(screen.queryByText(/Donations aren’t connected yet/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'One step' })).not.toBeInTheDocument();
    // The rest of the lede is untouched.
    expect(screen.getByRole('button', { name: '2 programs' })).toBeInTheDocument();
  });

  it('reports flowing gifts regardless of jurisdiction once donations exist', () => {
    renderHero({
      programCount: 1,
      donationsConnected: true,
      jurisdiction: jurisdictionFactsFor({ country: 'CA' }),
    });

    expect(screen.getByText(/Gifts are flowing straight into your finances/)).toBeInTheDocument();
  });
});

/**
 * The briefing was English-only until the `home` namespace existed: every string
 * was hardcoded in the component, so no locale could reach it. These cases are
 * the regression guard on that, and they assert real translated output rather
 * than merely that a key resolved.
 */
describe('TodayHero translation', () => {
  it('renders the whole lede in Spanish, including the pluralized figures', async () => {
    await i18n.changeLanguage('es');
    renderHero({ programCount: 3, openGrantsCount: 1 });

    expect(screen.getByText(/Estás al día/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3 programas' })).toBeInTheDocument();
    expect(screen.getByText(/están activos/)).toBeInTheDocument();
    // Singular agreement has to survive translation too.
    expect(screen.getByRole('button', { name: '1 convocatoria' })).toBeInTheDocument();
    expect(screen.getByText(/está abierta/)).toBeInTheDocument();
    // No English left behind.
    expect(screen.queryByText(/caught up/i)).not.toBeInTheDocument();
  });

  it('renders the greeting and the setup lede in Arabic', async () => {
    await i18n.changeLanguage('ar');
    renderHero({});

    expect(screen.getByText(/صباح الخير/)).toBeInTheDocument();
    expect(screen.getByText(/مساحة عملك جاهزة/)).toBeInTheDocument();
    // The Trans component keeps the button inside the translated sentence, so the
    // tappable figure survives a word order that differs from English.
    expect(screen.getByRole('button', { name: 'برامجك' })).toBeInTheDocument();
    expect(screen.queryByText(/Your workspace is ready/i)).not.toBeInTheDocument();
  });

  it('uses the Arabic dual form rather than falling back to the plural', async () => {
    await i18n.changeLanguage('ar');
    renderHero({ programCount: 2 });

    // Arabic has a distinct dual. i18next resolves `_two` from Intl.PluralRules,
    // which is exactly why the count travels with the figure instead of the model
    // pre-building an English-shaped noun phrase.
    expect(screen.getByRole('button', { name: 'برنامجان' })).toBeInTheDocument();
  });

  // The headline used to read the two-valued palette scene, so it said "Evening"
  // for every hour from 17:00 to 04:59 and "Morning" at 3pm. Afternoon did not
  // exist anywhere in the product.
  describe('time of day', () => {
    it('greets by the local time of day, not the palette', () => {
      renderHero({}, 0, 'afternoon');
      expect(screen.getByText(/Afternoon, Dishant/)).toBeInTheDocument();
      expect(screen.queryByText(/Evening, Dishant/)).not.toBeInTheDocument();
    });

    it('carries the matching mood into the eyebrow', () => {
      renderHero({}, 0, 'afternoon');
      expect(screen.getByText(/Hitting your stride/)).toBeInTheDocument();
    });

    it('has a distinct line for every key, so none silently reuses another', () => {
      const keys: GreetingTimeKey[] = ['morning', 'afternoon', 'evening', 'night'];
      const seen = keys.map((key) => {
        const { unmount } = render(
          <TodayHero
            timeOfDay={key}
            formattedDate="SUNDAY, JULY 26"
            firstName="Dishant"
            facts={empty}
            attentionCount={0}
            setActiveTab={vi.fn()}
          />,
        );
        const text = screen.getByRole('heading', { level: 1 }).textContent ?? '';
        unmount();
        return text;
      });
      expect(new Set(seen).size).toBe(keys.length);
    });
  });
});
