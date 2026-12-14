import React, { createContext, useContext, useMemo, useState } from 'react';

export interface CandidateAssertion {
  readonly id: string;
  readonly fact: string;
  readonly source: string;
  readonly targetCard: string;
}

export interface StoredMemoryAsset {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly detail: string;
  readonly mode: 'indexed' | 'indexing' | 'stored_only' | 'connected';
}

export interface MemoryPreviewState {
  readonly candidates: readonly CandidateAssertion[];
  readonly assets: readonly StoredMemoryAsset[];
  readonly foundedYear: string | null;
  readonly confirmCandidate: (id: string) => void;
  readonly skipCandidate: (id: string) => void;
  readonly addUploadedAsset: (name: string, kind: string, storeOnly: boolean) => void;
}

const INITIAL_CANDIDATES: readonly CandidateAssertion[] = [
  {
    id: 'cand-founded',
    fact: 'Founded year confirmed as 2014 on IRS 501c3 determination letter',
    source: 'IRS-501c3-Determination.pdf · Page 1',
    targetCard: 'Who we are',
  },
  {
    id: 'cand-audit-net',
    fact: 'FY25 unrestricted net assets confirmed at $418,220 after audit adjustment',
    source: 'FY25-Audited-Financials-214p.pdf · Page 14',
    targetCard: 'Yearly numbers',
  },
  {
    id: 'cand-pantry-route',
    fact: 'Mobile Pantry added East Fremont Thursday distribution (320 households/week)',
    source: 'Q4-Pantry-Routes-and-Roster.xlsx · Sheet 2',
    targetCard: 'Programs',
  },
  {
    id: 'cand-hud-match',
    fact: 'HUD Continuum NOFO requires 25% local cash or in-kind match by Feb 18',
    source: 'HUD-Continuum-NOFO-FY27-318p.pdf · Page 88',
    targetCard: 'Funders and grants',
  },
];

const INITIAL_ASSETS: readonly StoredMemoryAsset[] = [
  {
    id: 'asset-nofo-massive',
    name: 'HUD-Continuum-NOFO-FY27-318p.pdf',
    kind: 'Massive PDF · 94 MB',
    detail: 'Indexing page 194 of 318 · Grant requirements staged',
    mode: 'indexing',
  },
  {
    id: 'asset-connected',
    name: 'Google Drive & QuickBooks Online',
    kind: '2 Connected platforms',
    detail: 'Live sync · Grants folder & FY26 books',
    mode: 'connected',
  },
  {
    id: 'asset-photos',
    name: 'Spring-Mobile-Pantry-Photos (24 photos)',
    kind: 'Photos · JPG & HEIC',
    detail: 'Stored in org vault without OCR · Consented media',
    mode: 'stored_only',
  },
  {
    id: 'asset-excel',
    name: 'FY26-Master-Budget-and-Allocations.xlsx',
    kind: 'Excel · 6 sheets',
    detail: 'Structured tables parsed · Linked to Finances',
    mode: 'indexed',
  },
  {
    id: 'asset-csv',
    name: 'Q4-Donor-and-Pantry-Intake.csv',
    kind: 'CSV · 1,840 rows',
    detail: 'Deduplicated · Linked to Donors & Programs',
    mode: 'indexed',
  },
  {
    id: 'asset-docx',
    name: 'Community-Food-Hub-Case-Narrative.docx',
    kind: 'Word · 18 pages',
    detail: 'Org voice & report style profile learned',
    mode: 'indexed',
  },
  {
    id: 'asset-slides',
    name: 'Board-Annual-Impact-Review-FY26.pptx',
    kind: 'Slides · 34 slides',
    detail: 'Charts and outcomes indexed · Linked to Results',
    mode: 'indexed',
  },
  {
    id: 'asset-irs-small',
    name: 'IRS-501c3-Determination-and-W9.pdf',
    kind: 'Small PDF · 420 KB',
    detail: '2 pages indexed · Linked to Who we are',
    mode: 'indexed',
  },
];

const MemoryPreviewContext = createContext<MemoryPreviewState>({
  candidates: INITIAL_CANDIDATES,
  assets: INITIAL_ASSETS,
  foundedYear: null,
  confirmCandidate: () => undefined,
  skipCandidate: () => undefined,
  addUploadedAsset: () => undefined,
});

export function MemoryPreviewProvider({ children }: { readonly children: React.ReactNode }) {
  const [candidates, setCandidates] = useState<readonly CandidateAssertion[]>(INITIAL_CANDIDATES);
  const [assets, setAssets] = useState<readonly StoredMemoryAsset[]>(INITIAL_ASSETS);
  const [foundedYear, setFoundedYear] = useState<string | null>(null);

  const value = useMemo<MemoryPreviewState>(
    () => ({
      candidates,
      assets,
      foundedYear,
      confirmCandidate: (id: string) => {
        if (id === 'cand-founded') setFoundedYear('2014');
        setCandidates((prev) => prev.filter((item) => item.id !== id));
      },
      skipCandidate: (id: string) => {
        setCandidates((prev) => prev.filter((item) => item.id !== id));
      },
      addUploadedAsset: (name: string, kind: string, storeOnly: boolean) => {
        setAssets((prev) => [
          {
            id: `asset-${Date.now()}`,
            name,
            kind,
            detail: storeOnly ? 'Stored in org vault without indexing' : 'Queued for page indexing',
            mode: storeOnly ? 'stored_only' : 'indexing',
          },
          ...prev,
        ]);
      },
    }),
    [assets, candidates, foundedYear],
  );

  return <MemoryPreviewContext.Provider value={value}>{children}</MemoryPreviewContext.Provider>;
}

export const useMemoryPreview = () => useContext(MemoryPreviewContext);
