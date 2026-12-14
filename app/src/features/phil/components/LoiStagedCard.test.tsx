import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  LoiStagedCard,
  type LoiDocxResult,
  type LoiFolderResult,
  type LoiExportInputView,
} from './LoiStagedCard';

const folderResult: LoiFolderResult = {
  kind: 'folder',
  folderLabel: 'Hewlett Education LOI',
};

const exportInput: LoiExportInputView = {
  title: 'Bright Futures LOI',
  questionAnswers: {
    about: { content: 'Bright Futures. We expand access to early childhood education.' },
    theNeed: {
      content: 'Reading proficiency is below average. [SPECIFIC OUTCOME TO BE CONFIRMED]',
    },
    ourPrograms: { content: 'Early Readers: a literacy program.' },
    alignment: {
      content: 'Aligns with the funder. We respectfully request [ASK AMOUNT TO BE CONFIRMED].',
    },
  },
  nofoParsedQuestions: [
    { id: 'about', text: 'About Us' },
    { id: 'theNeed', text: 'The Need' },
    { id: 'ourPrograms', text: 'Our Programs' },
    { id: 'alignment', text: 'Alignment' },
  ],
};

const loiResult: LoiDocxResult = {
  kind: 'loi',
  title: 'Bright Futures LOI',
  sections: {
    about: 'Bright Futures. We expand access to early childhood education.',
    theNeed: 'Reading proficiency is below average. [SPECIFIC OUTCOME TO BE CONFIRMED]',
    ourPrograms: 'Early Readers: a literacy program.',
    alignment: 'Aligns with the funder. We respectfully request [ASK AMOUNT TO BE CONFIRMED].',
  },
  placeholders: ['[ASK AMOUNT TO BE CONFIRMED]', '[SPECIFIC OUTCOME TO BE CONFIRMED]'],
  exportInput,
};

describe('LoiStagedCard', () => {
  it('renders the folder result via EntityCreatedCard with the folder label', () => {
    const buildDocx = vi.fn(() => Promise.resolve(new Blob()));
    render(<LoiStagedCard result={folderResult} buildDocx={buildDocx} />);
    expect(screen.getByText('Hewlett Education LOI')).toBeInTheDocument();
  });

  it('renders the LOI composed-section summary and the honest placeholder list', () => {
    const buildDocx = vi.fn(() => Promise.resolve(new Blob()));
    render(<LoiStagedCard result={loiResult} buildDocx={buildDocx} />);
    // The composed-section headings are shown.
    expect(screen.getByText('About Us')).toBeInTheDocument();
    expect(screen.getByText('The Need')).toBeInTheDocument();
    expect(screen.getByText('Our Programs')).toBeInTheDocument();
    expect(screen.getByText('Alignment')).toBeInTheDocument();
    // The honest placeholders are surfaced as "still needs your input".
    expect(screen.getByText('[ASK AMOUNT TO BE CONFIRMED]')).toBeInTheDocument();
    expect(screen.getByText('[SPECIFIC OUTCOME TO BE CONFIRMED]')).toBeInTheDocument();
  });

  it('invokes the injected buildDocx seam on download without throwing', async () => {
    const buildDocx = vi.fn(() => Promise.resolve(new Blob(['x'])));
    render(<LoiStagedCard result={loiResult} buildDocx={buildDocx} />);
    const button = screen.getByRole('button', { name: /download \.docx/i });
    fireEvent.click(button);
    await waitFor(() => {
      expect(buildDocx).toHaveBeenCalledTimes(1);
    });
    expect(buildDocx).toHaveBeenCalledWith(exportInput);
  });
});
