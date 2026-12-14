import { describe, expect, it } from 'vitest';
import { appendStakeholderDisciplineAgentHint } from './stakeholderDisciplineAgentHint';

describe('appendStakeholderDisciplineAgentHint', () => {
  it('leaves standard nonprofit prompts untouched when preview is inactive', () => {
    expect(appendStakeholderDisciplineAgentHint('Show our grants', null)).toBe('Show our grants');
    expect(
      appendStakeholderDisciplineAgentHint('Show our grants', {
        viewer_principal_kind: 'nonprofit',
      }),
    ).toBe('Show our grants');
  });

  it('appends closed-enum Multi-Team Channel Context for non-nonprofit disciplines and test-org preview', () => {
    const boardTurn = appendStakeholderDisciplineAgentHint('Check cash runway', {
      viewer_principal_kind: 'board',
    });
    expect(boardTurn).toContain('Check cash runway');
    expect(boardTurn).toContain(
      '[Multi-Team Channel Context: Active Stakeholder Discipline = Board Member Fiduciary Oversight (board_read).',
    );

    const charityPreviewTurn = appendStakeholderDisciplineAgentHint('Stage vendor bills', {
      viewer_principal_kind: 'nonprofit',
      stakeholder_discipline_preview: true,
    });
    expect(charityPreviewTurn).toContain(
      'Active Stakeholder Discipline = Charities / Nonprofit Staff & Executive Director (ed_admin).',
    );

    // Idempotent if already appended
    expect(
      appendStakeholderDisciplineAgentHint(boardTurn, { viewer_principal_kind: 'board' }),
    ).toBe(boardTurn);
  });

  it('ignores unknown viewer_principal_kind values', () => {
    expect(
      appendStakeholderDisciplineAgentHint('Hello', {
        viewer_principal_kind: 'attacker_injected_role',
      }),
    ).toBe('Hello');
  });
});
