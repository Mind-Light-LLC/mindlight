/**
 * Who renders markdown in team chat, and who deliberately does not.
 *
 * Phil writes markdown. Teammates type plain text. Before this split, team chat
 * ran BOTH through `renderTeamMessageContent`, which only highlights @mentions,
 * so Phil's bold, bullets and pipe tables reached users as literal asterisks and
 * hyphens. Phil's replies now go through the same DOMPurify-sanitized renderer
 * his own chat surface uses.
 *
 * The second test is the one that protects teammates: a human who types
 * "the *real* problem" must keep their asterisks, so the human path must NOT
 * become a markdown renderer as a side effect of fixing Phil's.
 */

import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { renderTeamMessageContent } from './renderTeamMessageContent';
import { renderText } from '@/features/phil';

describe('team chat message rendering', () => {
  it("renders Phil's markdown as real formatting, not literal characters", () => {
    const { container } = render(<div>{renderText('**Five programs** are running.')}</div>);
    expect(container.querySelector('strong')).not.toBeNull();
    expect(container.textContent).toContain('Five programs');
    expect(container.textContent).not.toContain('**');
  });

  it('leaves a human message literal, so a typed asterisk survives', () => {
    const { container } = render(<div>{renderTeamMessageContent('the *real* problem')}</div>);
    expect(container.querySelector('strong')).toBeNull();
    expect(container.textContent).toContain('*real*');
  });

  it('still highlights an @mention in a human message', () => {
    const { container } = render(<div>{renderTeamMessageContent('hey @ana can you look')}</div>);
    expect(container.textContent).toContain('@ana');
    expect(container.querySelectorAll('span').length).toBeGreaterThan(0);
  });

  it('sanitizes script content out of an agent message', () => {
    const { container } = render(
      <div>{renderText('hello <script>window.__pwned = 1</script> there')}</div>,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('hello');
  });
});
