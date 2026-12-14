import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { auctionItemFromRecord } from '../../tabs/AuctionSubsection/auctionCatalogStorage';
import { readOf } from '../data/eventsPageData';
import { eventsPageFixture, FIXTURE_NOW, OPEN_HOUSE } from '../data/eventsPageFixture';
import {
  ALL_LOTS_SOLD,
  AUCTION_EMPTY,
  AUCTION_FAILED,
  auctionFace,
  auctionPipelineModel,
} from './auctionFace';

const FULL_LARGE: StencilView = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
};
const SUMMARY_LARGE: StencilView = { ...FULL_LARGE, visibility: 'summary' };

const face = (overrides = {}, size: Parameters<typeof auctionFace>[1] = 'large') =>
  auctionFace(eventsPageFixture(overrides), size, FIXTURE_NOW);

describe('auctionFace', () => {
  it('counts lots assigned to the next event against every lot on file', () => {
    const model = face();
    expect(model).toMatchObject({
      state: 'ready',
      figure: { value: 3, unit: 'of 5 lots for next event' },
      headline: '3 for Spring Apprentice Showcase and Benefit',
      line: '2 listed · 1 draft · 1 in catalog · 1 sold.',
      hiddenCount: 0,
    });
    if (model.state !== 'ready') throw new Error('expected ready');
    expect(model.rows).toEqual([
      { id: 'lot-2', title: 'Signed stage poster', status: 'Draft', startingBid: '$150' },
      { id: 'lot-3', title: 'Dinner for four', status: 'Listed', startingBid: '$150' },
      { id: 'lot-4', title: 'Studio pottery set', status: 'Listed', startingBid: '$150' },
    ]);
  });

  it('falls back to open catalog lots when none are assigned to the next event', () => {
    const items = eventsPageFixture().auctionItems?.filter((i) => i.id === 'lot-1') ?? [];
    expect(face({ auctionItems: items }, '1x1')).toEqual({
      state: 'ready',
      figure: { value: 1, unit: 'of 1 lot open' },
      headline: '1 lot in catalog',
      line: '0 listed · 1 draft.',
      rows: [],
      hiddenCount: 0,
    });
  });

  it('shows no active figure when every lot on record is already sold', () => {
    const soldOnly = [
      {
        id: 's-1',
        title: 'Framed print',
        status: 'Sold',
        eventId: OPEN_HOUSE,
        value: '200',
        startingBid: '0',
        donor: 'Donor',
        image: '',
      },
    ];
    expect(face({ auctionItems: soldOnly }, 'wide')).toMatchObject({
      state: 'ready',
      figure: null,
      headline: ALL_LOTS_SOLD,
      rows: [{ id: 's-1', title: 'Framed print', status: 'Sold', startingBid: 'No opening bid' }],
    });
  });

  it('distinguishes loading, failed, null catalog, and empty catalog', () => {
    const reads = eventsPageFixture().reads;
    expect(face({ reads: { ...reads, auction: readOf(true, null) } })).toEqual({
      state: 'loading',
    });
    expect(face({ reads: { ...reads, auction: readOf(false, 'denied') } })).toEqual({
      state: 'failed',
      sentence: AUCTION_FAILED,
    });
    expect(face({ auctionItems: null })).toEqual({ state: 'failed', sentence: AUCTION_FAILED });
    expect(face({ auctionItems: [] })).toEqual({ state: 'empty', sentence: AUCTION_EMPTY });
  });
});

describe('auctionPipelineModel', () => {
  it('maps Draft, Listed, and Sold stages with optional amounts, zeroLine, and summary privacy', () => {
    const data = eventsPageFixture();
    const model = auctionPipelineModel(face(), data, FULL_LARGE);
    expect(model.stages).toEqual([
      { id: 'draft', label: 'Draft', count: 2, amount: '$800' },
      { id: 'active', label: 'Listed', count: 2, amount: '$800' },
      { id: 'sold', label: 'Sold', count: 1, amount: '$400' },
    ]);
    expect(model.line).toContain('Spring Apprentice Showcase and Benefit');
    expect(model.zeroLine).toBe(AUCTION_EMPTY);

    const summary = auctionPipelineModel(face(), data, SUMMARY_LARGE);
    expect(summary.line).toBe('5 lots across 3 stages. Totals only.');
    expect(summary.line).not.toContain('Spring Apprentice Showcase');
    expect(summary.line).not.toContain('Dinner for four');

    const empty = eventsPageFixture({ auctionItems: [] });
    expect(auctionPipelineModel(face({ auctionItems: [] }), empty, FULL_LARGE)).toMatchObject({
      stages: [
        { id: 'draft', label: 'Draft', count: 0 },
        { id: 'active', label: 'Listed', count: 0 },
        { id: 'sold', label: 'Sold', count: 0 },
      ],
      zeroLine: AUCTION_EMPTY,
    });
  });

  it('falls back to startingBid when fair_market_value is null or zero across mixed stages', () => {
    const zeroFmvActive = auctionItemFromRecord({
      id: 'lot-zero-fmv',
      title: 'Pottery',
      fair_market_value: null,
      starting_bid: 150,
      status: 'Active',
    });
    const zeroFmvDraft = auctionItemFromRecord({
      id: 'lot-zero-draft',
      title: 'Lesson',
      fair_market_value: 0,
      starting_bid: 250,
      status: 'Draft',
    });
    const pricedDraft = auctionItemFromRecord({
      id: 'lot-priced-draft',
      title: 'Poster',
      fair_market_value: 400,
      starting_bid: 100,
      status: 'Draft',
    });
    const unpricedSold = auctionItemFromRecord({
      id: 'lot-unpriced-sold',
      title: 'Voucher',
      fair_market_value: null,
      starting_bid: 0,
      status: 'Sold',
    });
    const auctionItems = [zeroFmvActive, zeroFmvDraft, pricedDraft, unpricedSold];
    const data = eventsPageFixture({ auctionItems });
    const model = auctionPipelineModel(face({ auctionItems }), data, FULL_LARGE);
    expect(model.stages).toEqual([
      { id: 'draft', label: 'Draft', count: 2, amount: '$650' },
      { id: 'active', label: 'Listed', count: 1, amount: '$150' },
      { id: 'sold', label: 'Sold', count: 1 },
    ]);
  });
});
