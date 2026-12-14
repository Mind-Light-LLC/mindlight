import { describe, expect, it } from 'vitest';
import {
  extractPhilWorkflowTraceLabelsFromMessages,
  formatPhilConversationPreviewSnippet,
} from './philSidebarPreview';

describe('formatPhilConversationPreviewSnippet', () => {
  it('leaves normal short replies intact (word cap only)', () => {
    expect(formatPhilConversationPreviewSnippet('Hello. Next we can draft intake fields.')).toBe(
      'Hello. Next we can draft intake fields.',
    );
  });

  it('strips internal debrief-style dumps and keeps a short line', () => {
    const blob = [
      '**Interaction Summary:**',
      '',
      '* **User:** Help defining programs.',
      '* **Assistant:** Here are five questions…',
      '',
      '**Title Brainstorming**',
      '- Designing Core Nonprofit Programs',
      '',
      '**Draft:** Designing Core Nonprofit Programs',
      '',
      'Here is a numbered action plan with concrete next steps for your workspace.',
    ].join('\n');

    const out = formatPhilConversationPreviewSnippet(blob);
    expect(out.length).toBeLessThan(220);
    expect(out).toContain('numbered action plan');
    expect(out).not.toContain('Title Brainstorming');
    expect(out).not.toContain('**User:**');
  });

  it('does not mangle a normal long user paste without debrief markers', () => {
    const text = Array.from({ length: 80 }, () => 'word').join(' ');
    const out = formatPhilConversationPreviewSnippet(text);
    const words = out.replace(/…$/, '').split(' ');
    expect(words.length).toBeLessThanOrEqual(30);
  });
});

describe('extractPhilWorkflowTraceLabelsFromMessages', () => {
  it('reads labels from the latest assistant workflowTrace', () => {
    const labels = extractPhilWorkflowTraceLabelsFromMessages([
      { role: 'user', content: 'hi' },
      {
        role: 'assistant',
        content: 'done',
        workflowTrace: [{ detail: 'Clarify goals' }, { detail: 'Draft structures' }],
      },
    ]);
    expect(labels).toEqual(['Clarify goals', 'Draft structures']);
  });
});
