import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MultiSourcePresetBanner } from './MultiSourcePresetBanner';

describe('MultiSourcePresetBanner', () => {
  it('renders detected preset badge, summary counts, preset switcher, and Add CSV Source trigger', () => {
    const onSelectPreset = vi.fn();
    const onAddSourceClick = vi.fn();

    render(
      <MultiSourcePresetBanner
        sources={[
          {
            fileName: 'keela-export.csv',
            preset: 'keela',
            headers: ['Origin ID', 'Total Amount of Gift'],
            rows: [],
          },
        ]}
        activePreset="keela"
        summary={{
          rawRows: 24,
          cleanedGifts: 20,
          deduplicatedConstituents: 14,
          duplicatesCollapsed: 3,
          matchingGiftRows: 2,
          detectedPresets: ['keela'],
        }}
        onSelectPreset={onSelectPreset}
        onAddSourceClick={onAddSourceClick}
      />,
    );

    expect(screen.getByTestId('source-preset-badge-keela')).toHaveTextContent(
      'Preset: Keela Export',
    );
    const summary = screen.getByTestId('multisource-dedup-summary');
    expect(summary).toHaveTextContent('24 raw rows');
    expect(summary).toHaveTextContent('20 cleaned gifts');
    expect(summary).toHaveTextContent('14 constituents');
    expect(summary).toHaveTextContent('3 duplicates collapsed');
    expect(summary).toHaveTextContent('2 matching gifts');

    fireEvent.click(screen.getByRole('button', { name: 'Paybee Gala & Auction' }));
    expect(onSelectPreset).toHaveBeenCalledWith('paybee');

    fireEvent.click(screen.getByTestId('add-csv-source-btn'));
    expect(onAddSourceClick).toHaveBeenCalledTimes(1);
  });

  it('lists every source badge when multiple CSV exports are combined', () => {
    render(
      <MultiSourcePresetBanner
        sources={[
          { fileName: 'keela.csv', preset: 'keela', headers: [], rows: [] },
          { fileName: 'paybee.csv', preset: 'paybee', headers: [], rows: [] },
          { fileName: 'benevity.csv', preset: 'matching_gift', headers: [], rows: [] },
        ]}
        activePreset="generic"
        summary={{
          rawRows: 15,
          cleanedGifts: 14,
          deduplicatedConstituents: 9,
          duplicatesCollapsed: 1,
          matchingGiftRows: 3,
          detectedPresets: ['keela', 'paybee', 'matching_gift'],
        }}
      />,
    );

    expect(screen.getByTestId('source-preset-badge-keela')).toHaveTextContent(
      'Keela Export: keela.csv',
    );
    expect(screen.getByTestId('source-preset-badge-paybee')).toHaveTextContent(
      'Paybee Gala: paybee.csv',
    );
    expect(screen.getByTestId('source-preset-badge-matching_gift')).toHaveTextContent(
      'Corporate Match: benevity.csv',
    );
  });
});
