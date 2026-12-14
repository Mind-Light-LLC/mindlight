import { describe, expect, it } from 'vitest';
import { buildPhilFailureReport } from './philDiagnostics';

/**
 * The reported message goes to Sentry. Postgres writes the OFFENDING VALUE into
 * `details` on a constraint violation, so lifting `details` or `hint` into the
 * message shipped real donor and user data to a third party.
 */
describe('philDiagnostics never reports a Postgres value', () => {
  const report = (error: unknown) =>
    buildPhilFailureReport(error, { nonprofitId: 'np-1' } as never).message;

  it('does not lift details, which carries the offending value', () => {
    const pgError = {
      code: '23505',
      message: 'duplicate key value violates unique constraint',
      details: 'Key (email)=(jane.donor@example.org) already exists.',
      hint: null,
    };
    // message is present here, so it wins; the point is details never surfaces.
    expect(report(pgError)).not.toContain('jane.donor@example.org');
  });

  it('falls back to the error code, not to details, when there is no message', () => {
    const pgError = {
      code: '23503',
      details: 'Key (donor_id)=(a1b2) is not present in table "crm_contacts".',
      hint: 'Insert the parent row first, contact Maria Lopez.',
    };
    const out = report(pgError);
    expect(out).toBe('Database error 23503');
    expect(out).not.toContain('a1b2');
    expect(out).not.toContain('Maria Lopez');
  });

  it('still reports something useful when nothing is identifiable', () => {
    expect(report({})).toBe('Unknown error');
    expect(report(new Error('network timeout'))).toBe('network timeout');
  });
});
