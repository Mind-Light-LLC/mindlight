import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PHIL_SKILL_CATALOG } from '@features/phil';
import { SkillRegistrySection } from './SkillRegistrySection';

/**
 * Settings had a generated catalog of the READ TOOLS the model can call and no
 * catalog of Phil's skills at all, because all 22 contracts were module-private
 * to the engine. This section is the skills half; these tests pin that it stays
 * a projection of the engine rather than a hand-kept list.
 */
describe('SkillRegistrySection', () => {
  it('renders one row per registered skill', () => {
    render(<SkillRegistrySection />);
    const list = screen.getByTestId('skill-registry-list');
    expect(list.children).toHaveLength(PHIL_SKILL_CATALOG.length);
    expect(PHIL_SKILL_CATALOG.length).toBeGreaterThan(0);
  });

  /** The count in the copy is derived, so it can never disagree with the rows. */
  it('states the real count, not a hardcoded one', () => {
    render(<SkillRegistrySection />);
    expect(
      screen.getByText(new RegExp(`The ${PHIL_SKILL_CATALOG.length} skills Phil can run`)),
    ).toBeInTheDocument();
  });

  it('names skills the capability catalog never showed', () => {
    render(<SkillRegistrySection />);
    // grant_draft and build_surface are engine skills, not read tools, so they
    // appeared nowhere in settings before this section existed.
    expect(screen.getByTestId('skill-registry-row-grant_draft')).toBeInTheDocument();
    expect(screen.getByTestId('skill-registry-row-build_surface')).toBeInTheDocument();
  });

  it('separates skills from the read tools in the copy', () => {
    render(<SkillRegistrySection />);
    expect(screen.getByText(/Skills answer a request/)).toBeInTheDocument();
  });

  /**
   * The abstain list is the honest half: what Phil will NOT do. It is collapsed
   * by default and must actually be reachable, not decoration.
   */
  it('reveals what starts a skill and when it stands down', async () => {
    const user = userEvent.setup();
    render(<SkillRegistrySection />);
    await user.click(screen.getByTestId('skill-registry-row-grant_search'));
    expect(screen.getByText('What starts it')).toBeInTheDocument();
    expect(screen.getByText('When Phil stands down')).toBeInTheDocument();

    const grantSearch = PHIL_SKILL_CATALOG.find((s) => s.name === 'grant_search');
    expect(grantSearch?.abstainWhen.length).toBeGreaterThan(0);
    expect(screen.getByText(grantSearch!.abstainWhen[0])).toBeInTheDocument();
  });

  it('tells a person whether a skill can change their data', () => {
    render(<SkillRegistrySection />);
    const readOnly = PHIL_SKILL_CATALOG.filter((s) => s.approvalClass === 'read_only').length;
    expect(screen.getAllByText('Reads only')).toHaveLength(readOnly);
  });
});

/**
 * The manifest body is the reason the source is markdown rather than JSON. It is
 * prose whoever built the skill wrote about why it exists, which lived in a
 * module doc comment where no product owner would ever find it.
 */
describe('SkillRegistrySection manifest prose', () => {
  it('carries prose for every skill', () => {
    for (const skill of PHIL_SKILL_CATALOG) {
      expect(skill.doc.length).toBeGreaterThan(80);
    }
  });

  it('shows what a skill is for when the row is opened', async () => {
    const user = userEvent.setup();
    render(<SkillRegistrySection />);
    await user.click(screen.getByTestId('skill-registry-row-loi_draft'));
    expect(screen.getByText('What it is for')).toBeInTheDocument();
    // The first paragraph of loi_draft's own manifest, verbatim.
    expect(screen.getByText(/payoff of grant discovery/i)).toBeInTheDocument();
  });
});
