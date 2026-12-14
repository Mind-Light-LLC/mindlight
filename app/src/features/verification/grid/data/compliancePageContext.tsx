/**
 * The context every Compliance card reads through, on its own so a card module reaches it
 * without today's verification hooks. `CompliancePageDataProvider.tsx` fills it from those
 * hooks; a fixture or preview fills it by value.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { CompliancePageData } from './compliancePageData';

const CompliancePageDataContext = createContext<CompliancePageData | null>(null);

interface ValueProps {
  value: CompliancePageData;
  children: ReactNode;
}

/** Hands cards a value built elsewhere: a fixture or a preview. */
export function CompliancePageDataValue({ value, children }: ValueProps) {
  return (
    <CompliancePageDataContext.Provider value={value}>
      {children}
    </CompliancePageDataContext.Provider>
  );
}

/** What every Compliance card reads. Throws outside a provider, which is a wiring mistake. */
export function useCompliancePageData(): CompliancePageData {
  const value = useContext(CompliancePageDataContext);
  if (!value) throw new Error('useCompliancePageData needs a CompliancePageDataProvider above it.');
  return value;
}
