import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { PhilCard } from '@/types/philEnvelope';
import { PhilGrantDecisionCard } from './PhilGrantDecisionCard';
import { cleanGrantText, daysLeft, saveOutcomeView } from './PhilGrantDecisionCard.data';

const NOW = new Date('2026-10-06T12:00:00.000Z');

/** The card `find_grants_live` carries after 2026-10-06, every detail stated. */
const fullCard: PhilCard = {
  id: 'grant-opportunity-a.example/apply',
  kind: 'grant_opportunity',
  title: 'Funder A',
  data: {
    program: 'Family Housing Fund',
    fit: 'Strong',
    deadline: 'January 15, 2027',
    amount: '$25,000 to $50,000',
    matchRequired: '10% cash',
    askFormat: '2 page letter of inquiry',
    responseTime: 'about 8 weeks',
    eligibility: 'nonprofit · Los Angeles County',
    whyMatch: 'Funder A funds family housing.',
    missing: 'Whether fiscal sponsors may apply.',
    sourceUrl: 'https://a.example/apply',
    rankReason: 'Deadline in 101 days and award fits your budget.',
    amountMin: 25000,
    amountMax: 50000,
    awardsCount: 12,
    projectPeriod: '24 months',
    loiDeadline: 'November 3, 2026',
    fullProposalDeadline: 'January 15, 2027',
    eligibleApplicantTypes: ['nonprofit'],
    geographies: ['Los Angeles County'],
    focusAreas: ['housing'],
    invitationOnly: false,
    costShare: '1:1 in-kind',
    indirectCostCap: 10,
    applicationPortal: 'Submittable',
    registrationNeeds: ['SAM.gov', 'UEI'],
    programContact: 'Dana Ortiz, dortiz@example.org',
    opportunityNumber: 'HHS-2027-ACF-001',
    whyFit: 'Funds family housing in Los Angeles County.',
  },
};

function section(name: string) {
  return within(screen.getByRole('region', { name }));
}

describe('PhilGrantDecisionCard', () => {
  it('groups every stated detail under its section', () => {
    render(<PhilGrantDecisionCard card={fullCard} allowSave onSave={vi.fn()} now={NOW} />);

    const amount = section('Amount');
    expect(amount.getByText('$25,000 to $50,000')).toBeInTheDocument();
    expect(amount.getByText('12')).toBeInTheDocument();
    expect(amount.getByText('24 months')).toBeInTheDocument();

    const deadlines = section('Deadlines');
    expect(deadlines.getByText('November 3, 2026')).toBeInTheDocument();
    expect(deadlines.getByText('January 15, 2027')).toBeInTheDocument();
    expect(deadlines.getByText('28 days')).toBeInTheDocument();

    const who = section('Who can apply');
    expect(who.getByText('nonprofit')).toBeInTheDocument();
    expect(who.getByText('Los Angeles County')).toBeInTheDocument();
    expect(who.getByText('housing')).toBeInTheDocument();
    expect(who.getByText('Open to applications')).toBeInTheDocument();

    const fine = section('Fine print');
    expect(fine.getByText('10% cash')).toBeInTheDocument();
    expect(fine.getByText('1:1 in-kind')).toBeInTheDocument();
    expect(fine.getByText('10%')).toBeInTheDocument();
    expect(fine.getByText('about 8 weeks')).toBeInTheDocument();

    const how = section('How to apply');
    expect(how.getByText('Submittable')).toBeInTheDocument();
    expect(how.getByText('SAM.gov, UEI')).toBeInTheDocument();
    expect(how.getByText('Dana Ortiz, dortiz@example.org')).toBeInTheDocument();
    expect(how.getByText('HHS-2027-ACF-001')).toBeInTheDocument();

    const why = section('Why it fits');
    expect(why.getByText('Funder A funds family housing.')).toBeInTheDocument();
    expect(why.getByText('Funds family housing in Los Angeles County.')).toBeInTheDocument();
    expect(why.getByText(/Deadline in 101 days/)).toBeInTheDocument();

    expect(screen.getByText('Whether fiscal sponsors may apply.')).toBeInTheDocument();
    expect(screen.getByText("Read it on the funder's page today.")).toBeInTheDocument();
    expect(screen.getByTestId('phil-grant-fit-percent')).toHaveTextContent('92% match');
    expect(screen.getByTestId('phil-grant-relevance-bar')).toHaveStyle({ width: '92%' });
    expect(screen.getByTestId('phil-grant-eligibility-checks')).toHaveTextContent('Verified:');
    expect(screen.getByTestId('phil-grant-eligibility-checks')).toHaveTextContent('Watchout:');
    expect(screen.getByTestId('phil-grant-draft-loi')).toHaveTextContent('Draft LOI');
    expect(screen.getByTestId('phil-grant-start-application')).toHaveTextContent(
      'Start application',
    );
  });

  it('shows nothing it was not told, and says so once per empty section', () => {
    const sparse: PhilCard = {
      id: 'grant-2',
      kind: 'grant_opportunity',
      title: 'Funder B',
      data: {
        program: 'Open Fund',
        fit: 'Possible',
        deadline: 'Rolling',
        amount: 'Not stated',
        matchRequired: 'Not stated',
        askFormat: 'Not stated',
        responseTime: 'Not stated',
        eligibility: 'Not stated',
        sourceUrl: 'https://b.example/apply',
        amountMin: null,
        amountMax: null,
        invitationOnly: null,
        eligibleApplicantTypes: [],
        geographies: [],
        registrationNeeds: [],
      },
    };
    render(<PhilGrantDecisionCard card={sparse} allowSave onSave={vi.fn()} now={NOW} />);
    // The three terms a reader would otherwise guess at are named as unknown.
    expect(screen.getAllByText('Not stated')).toHaveLength(3);
    expect(section('Fine print').queryByText('Cost share')).not.toBeInTheDocument();
    expect(section('How to apply').queryByText('Portal')).not.toBeInTheDocument();
    expect(screen.queryByText('Open to applications')).not.toBeInTheDocument();
    expect(screen.queryByText('By invitation only')).not.toBeInTheDocument();
    // Amount and Who can apply had nothing stated.
    expect(screen.getAllByText("Not stated on the funder's page.")).toHaveLength(2);
    expect(section('Deadlines').getByText('Rolling')).toBeInTheDocument();
    expect(screen.queryByText(/days$/)).not.toBeInTheDocument();
  });

  it('keeps the merged eligibility line for a card saved before the split', () => {
    const legacy: PhilCard = {
      id: 'grant-3',
      kind: 'grant_opportunity',
      title: 'Funder C',
      data: { program: 'Legacy Fund', eligibility: '501(c)(3) nonprofits', amount: '$50,000' },
    };
    render(<PhilGrantDecisionCard card={legacy} allowSave={false} now={NOW} />);
    expect(section('Who can apply').getByText('501(c)(3) nonprofits')).toBeInTheDocument();
    expect(section('Amount').getByText('$50,000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save opportunity' })).toBeDisabled();
  });

  it('reports the save outcome in place', async () => {
    const onSave = vi.fn(async () => ({
      status: 'saved',
      id: 'g1',
      program: 'Family Housing Fund',
    }));
    render(<PhilGrantDecisionCard card={fullCard} allowSave onSave={onSave} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save opportunity' }));
    expect(onSave).toHaveBeenCalledWith(fullCard);
    expect(await screen.findByText('Saved to your grants as Researching.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
  });

  it('reports a refused save without claiming success', async () => {
    const onSave = vi.fn(async () => ({ status: 'error', message: 'Permission denied.' }));
    render(<PhilGrantDecisionCard card={fullCard} allowSave onSave={onSave} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save opportunity' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save. Permission denied.',
    );
    expect(screen.getByRole('button', { name: 'Save opportunity' })).toBeEnabled();
  });
});

describe('grant card helpers', () => {
  it('counts days only to a real future date', () => {
    expect(daysLeft('November 3, 2026', NOW)).toBe(28);
    expect(daysLeft('Rolling', NOW)).toBeNull();
    expect(daysLeft('October 1, 2026', NOW)).toBeNull();
    expect(daysLeft(null, NOW)).toBeNull();
  });

  it('reads only known save outcomes', () => {
    expect(saveOutcomeView({ status: 'already_tracked', id: 'x' })?.status).toBe('already_tracked');
    expect(saveOutcomeView(undefined)).toBeNull();
    expect(saveOutcomeView({ status: 'weird' })).toBeNull();
  });

  it('decodes HTML entities in scraped NOFO titles and funder names without em dashes', () => {
    expect(
      cleanGrantText(
        'Drug-Free Communities (DFC) Support Program &ndash; NEW (Year 1) &amp; Youth',
      ),
    ).toBe('Drug-Free Communities (DFC) Support Program - NEW (Year 1) & Youth');
    render(
      <PhilGrantDecisionCard
        card={{
          ...fullCard,
          title: 'CDC &amp; NCIPC',
          data: {
            ...fullCard.data,
            program: 'Drug-Free Communities (DFC) Support Program &ndash; NEW (Year 1)',
          },
        }}
        allowSave={false}
        now={NOW}
      />,
    );
    expect(
      screen.getByRole('heading', {
        name: 'Drug-Free Communities (DFC) Support Program - NEW (Year 1)',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('CDC & NCIPC')).toBeInTheDocument();
  });
});
