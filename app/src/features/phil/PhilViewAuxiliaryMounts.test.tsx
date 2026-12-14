import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import {
  buildWorkspaceSetupPrompt,
  persistWorkspaceSetupPayload,
  runWorkspaceSetupTurn,
} from './PhilViewAuxiliaryMounts';
import type { PhilFirstRunOnboardingPayload } from './components/PhilFirstRunOnboardingCard';

/**
 * `persistWorkspaceSetupPayload` drives the first Phil prompt after account
 * creation. Every `@api` write resolves with `{ data, error }` and NEVER
 * throws, so a bare `await` discards the error and reads a failed save as a
 * success. That is how a failed onboarding used to mark `confirm_programs`
 * done with a fabricated `confirmed_count` and tell Phil "Confirm what is
 * now on our record". These tests pin the contract that every write is
 * checked: a failed write surfaces in `writeFailures`/`inviteFailures`, the
 * `confirm_programs` rung is advanced only when every program create landed
 * (with the actual count), and the prompt builder never claims the record
 * was updated when it was not.
 *
 * `setupStepKeyForConnector` is the REAL implementation here (only the
 * network-touching members of `@api` are faked), so the tool→rung mapping is
 * exercised rather than restated, mirroring `PhilSetupLadderProgressMount.test.tsx`.
 */
const { updateProfile, updateMember, sendInvitation, programsCreate, setStepStatus } = vi.hoisted(
  () => ({
    updateProfile: vi.fn(),
    updateMember: vi.fn(),
    sendInvitation: vi.fn(),
    programsCreate: vi.fn(),
    setStepStatus: vi.fn(),
  }),
);

vi.mock('@api', async (importOriginal) => {
  // Spread the real barrel so transitive consumers (e.g. `@features/flags`'s
  // `FLAG_LINE_MAX`) keep resolving, then override only the network-touching
  // methods this function exercises. `setupStepKeyForConnector` stays real.
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    profileApi: { ...actual.profileApi, updateProfile },
    teamApi: { ...actual.teamApi, updateMember, sendInvitation },
    programsApi: { ...actual.programsApi, create: programsCreate },
    workspaceSetupApi: { ...actual.workspaceSetupApi, setStepStatus },
  };
});

/** The `@api` "write succeeded" envelope: a real payload, no error. */
function ok() {
  return { data: { id: 'row-1' }, error: null };
}

/** The `@api` "write refused" envelope: null payload, Error. It never throws. */
function fail(message: string) {
  return { data: null, error: new Error(message) };
}

function basePayload(
  overrides: Partial<PhilFirstRunOnboardingPayload> = {},
): PhilFirstRunOnboardingPayload {
  return {
    jobTitle: 'Executive Director',
    department: 'Operations',
    responsibilities: 'Oversee programs',
    priorities: 'Confirm programs',
    inviteEmails: [],
    programs: [],
    selectedTools: [],
    recurringSubscriptions: [],
    selectedPlanTier: 'free',
    ...overrides,
  };
}

describe('persistWorkspaceSetupPayload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateProfile.mockResolvedValue(ok());
    updateMember.mockResolvedValue(ok());
    sendInvitation.mockResolvedValue(ok());
    programsCreate.mockResolvedValue(ok());
    setStepStatus.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes profile, team, programs, the rung, connector steps, and invites on the happy path', async () => {
    const payload = basePayload({
      programs: [
        { name: 'Youth Mentorship', description: 'Weekly tutoring' },
        { name: 'Food Pantry', description: '' },
      ],
      selectedTools: ['plaid', 'quickbooks'],
      inviteEmails: ['a@x.com', 'b@x.com'],
    });

    const result = await persistWorkspaceSetupPayload('org-1', 'user-1', 'team-1', payload);

    expect(result.writeFailures).toEqual([]);
    expect(result.inviteFailures).toEqual([]);

    expect(updateProfile).toHaveBeenCalledWith('user-1', {
      job_title: 'Executive Director',
      department: 'Operations',
    });
    expect(updateMember).toHaveBeenCalledWith('team-1', {
      job_title: 'Executive Director',
      department: 'Operations',
    });
    expect(programsCreate).toHaveBeenCalledTimes(2);
    expect(programsCreate).toHaveBeenNthCalledWith(1, 'org-1', {
      name: 'Youth Mentorship',
      description: 'Weekly tutoring',
      status: 'active',
    });
    expect(programsCreate).toHaveBeenNthCalledWith(2, 'org-1', {
      name: 'Food Pantry',
      description: null,
      status: 'active',
    });

    // One `confirm_programs → done` write plus two connector `active` writes.
    expect(setStepStatus).toHaveBeenCalledTimes(3);
    expect(setStepStatus).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      stepKey: 'confirm_programs',
      status: 'done',
      detail: { confirmed_count: 2, source: 'phil_workspace_setup' },
    });
    expect(setStepStatus).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      stepKey: 'connect_bank',
      status: 'active',
      detail: {
        selected_tools: ['plaid', 'quickbooks'],
        recurring_subscriptions: [],
        selected_plan_tier: 'free',
      },
    });
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'org-1', stepKey: 'connect_accounting' }),
    );
    expect(sendInvitation).toHaveBeenCalledTimes(2);
    expect(sendInvitation).toHaveBeenNthCalledWith(1, {
      nonprofit_id: 'org-1',
      email: 'a@x.com',
      role: 'staff',
    });
  });

  it('records a profile write failure, reports it, and still runs the remaining writes', async () => {
    updateProfile.mockResolvedValue(fail('rls denied'));

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      undefined,
      basePayload({ programs: [{ name: 'P', description: '' }], selectedTools: ['plaid'] }),
    );

    expect(result.writeFailures).toEqual(['Profile update failed: rls denied']);
    // The profile failure does NOT block the rest of the flow.
    expect(updateMember).not.toHaveBeenCalled();
    expect(programsCreate).toHaveBeenCalledTimes(1);
    // Programs all succeeded, so the rung still advances (the rung depends on
    // program creates, not on the profile write).
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs', status: 'done' }),
    );
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'connect_bank', status: 'active' }),
    );
  });

  // The deterministic RLS case from the report: teamApi.updateMember targets
  // the current user's own nonprofit_team row, whose only UPDATE policy
  // (can_manage_nonprofit_team_member) returns false for self, so this write
  // is refused on every execution and used to be swallowed silently.
  it('records the self-row team update failure that RLS refuses for every user', async () => {
    updateMember.mockResolvedValue(fail('new row violates row-level security policy'));

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ programs: [{ name: 'P', description: '' }] }),
    );

    expect(result.writeFailures).toHaveLength(1);
    expect(result.writeFailures[0]).toMatch(/^Team role update failed: /);
    expect(result.writeFailures[0]).toContain('row-level security');
  });

  it('skips the team write entirely when teamMembershipId is undefined', async () => {
    await persistWorkspaceSetupPayload('org-1', 'user-1', undefined, basePayload());

    expect(updateMember).not.toHaveBeenCalled();
  });

  it('does NOT mark confirm_programs done when only some program creates succeed', async () => {
    programsCreate.mockResolvedValueOnce(ok()).mockResolvedValueOnce(fail('edge failed'));

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({
        programs: [
          { name: 'Good', description: '' },
          { name: 'Bad', description: '' },
        ],
      }),
    );

    expect(programsCreate).toHaveBeenCalledTimes(2);
    expect(setStepStatus).not.toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs', status: 'done' }),
    );
    expect(result.writeFailures).toEqual(['Program "Bad" was not created: edge failed']);
  });

  it('does NOT mark confirm_programs done when every program create fails', async () => {
    programsCreate.mockResolvedValue(fail('edge down'));

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ programs: [{ name: 'Only', description: '' }] }),
    );

    expect(setStepStatus).not.toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs', status: 'done' }),
    );
    expect(result.writeFailures).toEqual(['Program "Only" was not created: edge down']);
  });

  it('marks confirm_programs done with the actual create count, never the submitted count', async () => {
    // The card never submits blank-named programs, but the function defends
    // against them: a blank name is skipped and `confirmed_count` reflects
    // only the rows actually written.
    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({
        programs: [
          { name: 'Real', description: '' },
          { name: '   ', description: '' },
        ],
      }),
    );

    expect(programsCreate).toHaveBeenCalledTimes(1);
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        stepKey: 'confirm_programs',
        status: 'done',
        detail: { confirmed_count: 1, source: 'phil_workspace_setup' },
      }),
    );
    expect(result.writeFailures).toEqual([]);
  });

  it('does not mark confirm_programs done when every program name is blank', async () => {
    await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({
        programs: [
          { name: '   ', description: '' },
          { name: '', description: '' },
        ],
      }),
    );

    expect(programsCreate).not.toHaveBeenCalled();
    expect(setStepStatus).not.toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs' }),
    );
  });

  it('does not touch confirm_programs when there are no programs', async () => {
    await persistWorkspaceSetupPayload('org-1', 'user-1', 'team-1', basePayload({ programs: [] }));

    expect(programsCreate).not.toHaveBeenCalled();
    expect(setStepStatus).not.toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs' }),
    );
  });

  it('records a confirm_programs step write failure', async () => {
    setStepStatus.mockImplementation(async (params: { stepKey: string }) => {
      if (params.stepKey === 'confirm_programs') return { error: new Error('rls denied') };
      return { error: null };
    });

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ programs: [{ name: 'P', description: '' }] }),
    );

    expect(result.writeFailures).toEqual(['Confirm-programs step update failed: rls denied']);
  });

  it('records a connector step write failure per tool and still attempts the rest', async () => {
    setStepStatus.mockImplementation(async (params: { stepKey: string }) => {
      if (params.stepKey === 'connect_bank') return { error: new Error('rls denied') };
      return { error: null };
    });

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ selectedTools: ['plaid', 'quickbooks'] }),
    );

    expect(result.writeFailures).toEqual([
      'Connector step "connect_bank" update failed: rls denied',
    ]);
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'connect_accounting', status: 'active' }),
    );
  });

  it('skips connector steps that map to no rung (csv, google_workspace)', async () => {
    await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ selectedTools: ['csv', 'google_workspace'] }),
    );

    // No confirm_programs (no programs), no connector steps (no mappings).
    expect(setStepStatus).not.toHaveBeenCalled();
  });

  it('collects invitation failures separately from write failures', async () => {
    sendInvitation.mockResolvedValue(fail('edge failed'));

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ inviteEmails: ['x@y.com'] }),
    );

    expect(result.writeFailures).toEqual([]);
    expect(result.inviteFailures).toEqual(['Invitation to x@y.com was NOT sent: edge failed']);
  });

  it('surfaces write and invite failures together and still advances nothing on the rung', async () => {
    updateProfile.mockResolvedValue(fail('profile rls'));
    programsCreate.mockResolvedValue(fail('edge down'));
    sendInvitation.mockResolvedValue(fail('edge failed'));

    const result = await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({
        programs: [{ name: 'P', description: '' }],
        inviteEmails: ['x@y.com'],
      }),
    );

    expect(result.writeFailures).toEqual([
      'Profile update failed: profile rls',
      'Program "P" was not created: edge down',
    ]);
    expect(result.inviteFailures).toEqual(['Invitation to x@y.com was NOT sent: edge failed']);
    // No `done` write because the program create failed.
    expect(setStepStatus).not.toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs', status: 'done' }),
    );
  });

  // The `@api` contract: these calls resolve rather than reject on failure.
  // The function must therefore resolve (not throw) even when every write is
  // refused, so the caller's `try/finally` (no `catch`) can still surface the
  // failures in the prompt rather than crashing the onboarding submit.
  it('never throws when every write fails: resolves with all failures collected', async () => {
    updateProfile.mockResolvedValue(fail('e1'));
    updateMember.mockResolvedValue(fail('e2'));
    programsCreate.mockResolvedValue(fail('e3'));
    setStepStatus.mockResolvedValue({ error: new Error('e4') });
    sendInvitation.mockResolvedValue(fail('e5'));

    await expect(
      persistWorkspaceSetupPayload(
        'org-1',
        'user-1',
        'team-1',
        basePayload({
          programs: [{ name: 'P', description: '' }],
          selectedTools: ['plaid'],
          inviteEmails: ['x@y.com'],
        }),
      ),
    ).resolves.toEqual({
      // confirm_programs `done` is never written (program create failed), so
      // its step-error path is absent; the connector step does fire and fails.
      writeFailures: [
        'Profile update failed: e1',
        'Team role update failed: e2',
        'Program "P" was not created: e3',
        'Connector step "connect_bank" update failed: e4',
      ],
      inviteFailures: ['Invitation to x@y.com was NOT sent: e5'],
    });
  });

  it('does not invent a role or department when both were left blank', async () => {
    await persistWorkspaceSetupPayload(
      'org-1',
      'user-1',
      'team-1',
      basePayload({ jobTitle: '   ', department: '' }),
    );
    expect(updateProfile).not.toHaveBeenCalled();
    expect(updateMember).not.toHaveBeenCalled();
  });
});

describe('buildWorkspaceSetupPrompt', () => {
  const payload = basePayload({
    jobTitle: 'Executive Director',
    programs: [{ name: 'Youth Mentorship', description: 'Weekly tutoring' }],
    selectedTools: ['plaid'],
    recurringSubscriptions: [{ vendor: 'QuickBooks', amount: '45', cadence: 'monthly' }],
    selectedPlanTier: 'plus',
  });

  const happyPath =
    'I just set up Rivertown Youth as Executive Director in Operations. Active programs: Youth Mentorship (Weekly tutoring). Active subscriptions: Connected stack: plaid. Recurring subscriptions: QuickBooks (45 monthly). Mind Light plan: plus. Confirm what is now on our record and guide me through our next setup or grant-fit step.';

  it('produces the happy-path prompt and asserts the record was updated when nothing failed', () => {
    const prompt = buildWorkspaceSetupPrompt('Rivertown Youth', payload);

    expect(prompt).toBe(happyPath);
    expect(prompt).not.toContain('FAILED');
  });

  it('preserves the exact invitation-failure wording when only invites failed (backward compat)', () => {
    const prompt = buildWorkspaceSetupPrompt('Rivertown Youth', payload, {
      inviteFailures: ['Invitation to x@y.com was NOT sent: edge failed'],
    });

    expect(prompt).toBe(
      `${happyPath}\n\nBefore anything else, tell me verbatim that these invitations FAILED and nobody was emailed: Invitation to x@y.com was NOT sent: edge failed`,
    );
  });

  it('does NOT assert "on our record" when workspace writes failed', () => {
    const prompt = buildWorkspaceSetupPrompt('Rivertown Youth', payload, {
      writeFailures: ['Profile update failed: rls denied'],
    });

    expect(prompt).not.toContain('Confirm what is now on our record');
    expect(prompt).toContain('workspace saves failed');
    expect(prompt).toContain('nothing should be treated as on our record');
    expect(prompt).toContain('Profile update failed: rls denied');
    expect(prompt).toContain('these workspace saves FAILED');
    expect(prompt).toContain('nothing was committed to our record');
  });

  it('combines write and invite failure directives when both happened', () => {
    const prompt = buildWorkspaceSetupPrompt('Rivertown Youth', payload, {
      writeFailures: ['Profile update failed: rls denied'],
      inviteFailures: ['Invitation to x@y.com was NOT sent: edge failed'],
    });

    expect(prompt).not.toContain('Confirm what is now on our record');
    expect(prompt).toContain('these workspace saves FAILED');
    expect(prompt).toContain('these invitations FAILED and nobody was emailed');
    expect(prompt).toContain('Profile update failed: rls denied');
    expect(prompt).toContain('Invitation to x@y.com was NOT sent: edge failed');
    // Both directives are present in one "Before anything else" sentence.
    expect(prompt).toMatch(
      /Before anything else, tell me verbatim that these workspace saves FAILED[^]*these invitations FAILED/,
    );
  });

  it('leaves an unstated role unknown in the first Phil prompt', () => {
    const prompt = buildWorkspaceSetupPrompt(
      'Rivertown Youth',
      basePayload({ jobTitle: '', department: '', programs: [] }),
    );
    expect(prompt).toContain('My role is not on record yet');
    expect(prompt).not.toContain('Administrator');
    expect(prompt).not.toContain('Operations & Programs');
  });

  it('falls back to the "this organization" placeholder when orgName is null', () => {
    const prompt = buildWorkspaceSetupPrompt(null, payload, {});
    expect(prompt).toContain('I just set up this organization as');
  });
});

describe('runWorkspaceSetupTurn', () => {
  // The PhilViewContent caller used to assert "Confirm what is now on our
  // record" unconditionally. This helper is the seam that stopped doing that:
  // it threads `persistWorkspaceSetupPayload`'s failure groups straight into
  // `buildWorkspaceSetupPrompt`, so the first Phil turn reflects what really
  // landed rather than what was intended. The mocks below mirror
  // `persistWorkspaceSetupPayload`'s mocks above.
  beforeEach(() => {
    vi.clearAllMocks();
    updateProfile.mockResolvedValue(ok());
    updateMember.mockResolvedValue(ok());
    sendInvitation.mockResolvedValue(ok());
    programsCreate.mockResolvedValue(ok());
    setStepStatus.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the happy-path prompt when every write succeeds', async () => {
    const prompt = await runWorkspaceSetupTurn(
      { id: 'org-1', name: 'Rivertown Youth' },
      'user-1',
      'team-1',
      basePayload({ programs: [{ name: 'P', description: '' }] }),
    );

    expect(prompt).toContain('Confirm what is now on our record');
    expect(prompt).not.toContain('FAILED');
    expect(updateProfile).toHaveBeenCalledWith('user-1', expect.anything());
    // All program creates succeeded, so the rung advanced.
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({ stepKey: 'confirm_programs', status: 'done' }),
    );
  });

  it('threads write failures into the prompt so Phil does not claim success', async () => {
    programsCreate.mockResolvedValue(fail('edge down'));

    const prompt = await runWorkspaceSetupTurn(
      { id: 'org-1', name: 'Rivertown Youth' },
      'user-1',
      'team-1',
      basePayload({ programs: [{ name: 'P', description: '' }] }),
    );

    expect(prompt).not.toContain('Confirm what is now on our record');
    expect(prompt).toContain('workspace saves failed');
    expect(prompt).toContain('Program "P" was not created: edge down');
  });

  it('never asserts success when the organization identity is missing', async () => {
    const prompt = await runWorkspaceSetupTurn(
      { id: undefined, name: null },
      'user-1',
      'team-1',
      basePayload(),
    );

    // Defensive branch: no writes attempted, and the prompt must not claim the
    // record was updated.
    expect(updateProfile).not.toHaveBeenCalled();
    expect(prompt).not.toContain('Confirm what is now on our record');
    expect(prompt).toContain('Workspace setup skipped: missing nonprofit identity.');
  });
});
