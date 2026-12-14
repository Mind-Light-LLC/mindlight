import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SkillEntry } from '@features/skills';
import { SkillCatalogRow } from './SkillCatalogRow';

const skill = (over: Partial<SkillEntry> = {}): SkillEntry => ({
  name: 'list_open_grants',
  label: 'List Open Grants',
  description: 'Short summary.',
  details: 'Use when the user asks about grants. Returns id, name, funder. Do NOT use for X.',
  domain: 'grants',
  access: 'read',
  risk: 'read_only',
  inputs: [
    { name: 'limit', type: 'integer', description: 'Maximum grants to return.', required: false },
  ],
  actionName: null,
  searchText: 'list open grants',
  ...over,
});

describe('SkillCatalogRow', () => {
  afterEach(cleanup);

  it('starts collapsed and exposes an accessible disclosure button', () => {
    render(
      <ul>
        <SkillCatalogRow skill={skill()} />
      </ul>,
    );
    const button = screen.getByRole('button', { name: /list open grants/i });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/Data it takes in/i)).toBeNull();
  });

  it('expands on click to reveal the full details and the input data points', () => {
    render(
      <ul>
        <SkillCatalogRow skill={skill()} />
      </ul>,
    );
    fireEvent.click(screen.getByRole('button', { name: /list open grants/i }));

    const button = screen.getByRole('button', { name: /list open grants/i });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/Returns id, name, funder/i)).toBeTruthy();
    expect(screen.getByText('Data it takes in')).toBeTruthy();
    expect(screen.getByText('limit')).toBeTruthy();
    expect(screen.getByText('Maximum grants to return.')).toBeTruthy();
  });

  it('shows "No inputs needed" when the skill declares no data points', () => {
    render(
      <ul>
        <SkillCatalogRow skill={skill({ inputs: [] })} />
      </ul>,
    );
    fireEvent.click(screen.getByRole('button', { name: /list open grants/i }));
    expect(screen.getByText(/No inputs needed/i)).toBeTruthy();
  });
});
