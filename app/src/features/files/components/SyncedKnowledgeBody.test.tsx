import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SyncedKnowledgeBody } from './SyncedKnowledgeBody';

describe('SyncedKnowledgeBody', () => {
  it('renders empty state when extracted text is blank', () => {
    render(<SyncedKnowledgeBody text="" fallbackTitle="Doc" isEmail={false} isSheet={false} />);
    expect(screen.getByText('No extracted text is stored for this item yet.')).toBeInTheDocument();
  });

  it('renders parsed email metadata and message body', () => {
    render(
      <SyncedKnowledgeBody
        text={
          'Subject: Grant Renewal\nFrom: ops@funder.org\nDate: Dec 9\nAttachments: form.pdf\n\nPlease sign and return.'
        }
        fallbackTitle="Fallback"
        isEmail
        isSheet={false}
      />,
    );
    expect(screen.getByTestId('synced-gmail-header')).toHaveTextContent('Subject: Grant Renewal');
    expect(screen.getByTestId('synced-gmail-header')).toHaveTextContent('ops@funder.org');
    expect(screen.getByTestId('synced-gmail-header')).toHaveTextContent('form.pdf');
    expect(screen.getByTestId('synced-gmail-body')).toHaveTextContent('Please sign and return.');
  });

  it('renders sanitized sheet table with governance note and falls back to preformatted text', () => {
    const { rerender } = render(
      <SyncedKnowledgeBody
        text={
          'Columns: Fund, Amount\nGovernance note: Email column removed.\nRow 1: Fund: General | Amount: $10,000'
        }
        fallbackTitle="Budget"
        isEmail={false}
        isSheet
      />,
    );
    expect(screen.getByTestId('synced-sheet-governance-note')).toHaveTextContent(
      'Governance note: Email column removed.',
    );
    expect(screen.getByTestId('synced-sheet-table')).toHaveTextContent('General');
    expect(screen.getByTestId('synced-sheet-table')).toHaveTextContent('$10,000');

    rerender(
      <SyncedKnowledgeBody
        text="Unstructured sheet summary text"
        fallbackTitle="Budget"
        isEmail={false}
        isSheet
      />,
    );
    expect(screen.getByText('Unstructured sheet summary text')).toBeInTheDocument();
  });

  it('renders multi-paragraph Google Doc content', () => {
    render(
      <SyncedKnowledgeBody
        text={'First paragraph of narrative.\n\nSecond paragraph with outcomes.'}
        fallbackTitle="Narrative"
        isEmail={false}
        isSheet={false}
      />,
    );
    const article = screen.getByTestId('synced-doc-content');
    expect(article).toHaveTextContent('First paragraph of narrative.');
    expect(article).toHaveTextContent('Second paragraph with outcomes.');
    expect(article.querySelectorAll('p')).toHaveLength(2);
  });
});
