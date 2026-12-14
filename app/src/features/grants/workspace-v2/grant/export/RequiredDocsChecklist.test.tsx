import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RequiredDocsChecklist from './RequiredDocsChecklist';

/**
 * The checklist reflects the document_checklist column with an honest empty state
 * and tolerates a malformed value.
 */

describe('RequiredDocsChecklist', () => {
  it('renders the required documents and their state', () => {
    render(
      <RequiredDocsChecklist
        documentChecklist={[
          { document_name: 'IRS determination letter', status: 'pending', required: true },
          { document_name: 'Board roster', status: 'complete', required: false },
        ]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Required documents' })).toBeInTheDocument();
    expect(screen.getByText('IRS determination letter')).toBeInTheDocument();
    expect(screen.getByText('pending')).toBeInTheDocument();
    expect(screen.getByText('complete')).toBeInTheDocument();
  });

  it('shows an honest empty state when there is no checklist', () => {
    render(<RequiredDocsChecklist documentChecklist={null} />);
    expect(screen.getByText(/No required documents listed/i)).toBeInTheDocument();
  });

  it('tolerates a malformed checklist value', () => {
    render(<RequiredDocsChecklist documentChecklist={{ not: 'an array' }} />);
    expect(screen.getByText(/No required documents listed/i)).toBeInTheDocument();
  });
});
