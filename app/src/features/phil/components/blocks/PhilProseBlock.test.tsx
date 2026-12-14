import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilProseBlock } from './PhilProseBlock';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';
import type { PhilProseBlock as PhilProseBlockData } from '@/types/philEnvelope';

describe('PhilProseBlock', () => {
  it('matches the streaming row typography, so prose does not reflow at finalize', () => {
    // The live row paints through `philAssistantMessageTextStyle`; this block takes
    // over the same prose the moment `blocks` arrives. A local type scale here made
    // the answer visibly jump fonts and sizes when streaming ended.
    const block: PhilProseBlockData = { kind: 'prose', markdown: 'Steady typography.' };
    render(<PhilProseBlock block={block} />);
    expect(screen.getByTestId('phil-block-prose')).toHaveStyle({
      fontFamily: String(philAssistantMessageTextStyle.fontFamily),
      fontSize: String(philAssistantMessageTextStyle.fontSize),
      lineHeight: String(philAssistantMessageTextStyle.lineHeight),
    });
  });

  it('renders markdown (bold + heading) through the sanitizer', () => {
    const block: PhilProseBlockData = { kind: 'prose', markdown: '## Heading\n**bold text** here' };
    const { container } = render(<PhilProseBlock block={block} />);
    expect(container.querySelector('strong')).not.toBeNull();
    expect(screen.getByTestId('phil-block-prose')).toHaveTextContent('bold text');
    expect(screen.getByTestId('phil-block-prose')).toHaveTextContent('Heading');
  });

  it('strips a script payload (asserts sanitization)', () => {
    const block: PhilProseBlockData = {
      kind: 'prose',
      markdown: 'safe text <script>window.__pwned = true;</script>',
    };
    const { container } = render(<PhilProseBlock block={block} />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('__pwned');
    expect(screen.getByTestId('phil-block-prose')).toHaveTextContent('safe text');
  });

  // GHSA-c2j3-45gr-mqc4 (dompurify <= 3.4.11): when a custom element is allowed via
  // `CUSTOM_ELEMENT_HANDLING.tagNameCheck`, it skips `afterSanitizeElements`, so an app
  // relying on that hook to strip attributes keeps them on the custom element -- a
  // second-order XSS gadget once the element re-injects the value into innerHTML.
  // Phil's sanitizer never opts into `CUSTOM_ELEMENT_HANDLING` and registers no hooks;
  // it is a plain ALLOWED_TAGS allowlist, so custom elements are dropped outright.
  // These two cases pin that posture: if someone later allows custom elements here,
  // they fail and force a look at the hook policy before shipping.
  it('drops a custom element and its attributes (CUSTOM_ELEMENT_HANDLING vector)', () => {
    const block: PhilProseBlockData = {
      kind: 'prose',
      markdown:
        'before <x-phil-widget data-payload="&lt;img src=x onerror=alert(1)&gt;" onclick="alert(2)">inner</x-phil-widget> after',
    };
    const { container } = render(<PhilProseBlock block={block} />);

    expect(container.querySelector('x-phil-widget')).toBeNull();
    expect(container.innerHTML).not.toContain('x-phil-widget');
    // The attribute value is the gadget the advisory describes; it must not survive.
    expect(container.innerHTML).not.toContain('data-payload');
    expect(container.innerHTML).not.toContain('onerror');
    expect(container.innerHTML).not.toContain('onclick');
    // Surrounding prose still renders (KEEP_CONTENT keeps inner text, not the tag).
    expect(screen.getByTestId('phil-block-prose')).toHaveTextContent('before');
    expect(screen.getByTestId('phil-block-prose')).toHaveTextContent('after');
  });

  it('drops a customized built-in element rather than trusting is=', () => {
    const block: PhilProseBlockData = {
      kind: 'prose',
      markdown: 'text <span is="evil-span" onmouseover="alert(1)">span body</span> tail',
    };
    const { container } = render(<PhilProseBlock block={block} />);

    // `span` is allowlisted, but `is=` and event handlers are not in ALLOWED_ATTR.
    expect(container.innerHTML).not.toContain('is="evil-span"');
    expect(container.innerHTML).not.toContain('onmouseover');
    expect(screen.getByTestId('phil-block-prose')).toHaveTextContent('span body');
  });

  it('renders block.citations as pills instead of dropping them', () => {
    const block: PhilProseBlockData = {
      kind: 'prose',
      markdown: 'A grounded answer.',
      citations: [{ kind: 'program', programId: 'p1', sourceClass: 'verified_internal' }],
    };
    render(<PhilProseBlock block={block} />);
    expect(screen.getByTestId('phil-block-citations')).toBeInTheDocument();
    expect(screen.getByTestId('phil-citation-pill')).toBeInTheDocument();
    expect(screen.getByText('Program')).toBeInTheDocument();
  });

  it('renders no citation row when the block carries none', () => {
    const block: PhilProseBlockData = { kind: 'prose', markdown: 'No sources here.' };
    render(<PhilProseBlock block={block} />);
    expect(screen.queryByTestId('phil-block-citations')).toBeNull();
  });
});
