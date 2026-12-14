/**
 * Supplies citation entity names to the block citation rows.
 *
 * The pills live several layers below the message body (message -> block renderer
 * -> block component -> citation row), and only the message body knows the
 * nonprofit. Threading a name index down that chain would touch every block
 * component for a purely presentational lookup, so it rides a context instead.
 *
 * Absent provider means an empty index, which means every pill keeps the kind
 * label it renders today. Nothing here can fail a render.
 */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { programsApi } from '@api';
import { indexRowsByName, type PhilCitationNameIndex } from './philCitationEntityNames';

const PhilCitationNamesContext = createContext<PhilCitationNameIndex | null>(null);

/** Read the name index. Null when no provider is mounted. */
export function usePhilCitationNames(): PhilCitationNameIndex | null {
  return useContext(PhilCitationNamesContext);
}

export interface PhilCitationNamesProviderProps {
  nonprofitId?: string | null;
  children: React.ReactNode;
}

/**
 * Loads the name lookups once per nonprofit for the lifetime of the chat surface.
 * Programs first: they are the kind Phil cites most and the one that produced four
 * identical pills. Adding a kind is one more fetch merged into the same index.
 */
export function PhilCitationNamesProvider({
  nonprofitId,
  children,
}: PhilCitationNamesProviderProps) {
  const [index, setIndex] = useState<PhilCitationNameIndex>({});

  useEffect(() => {
    if (!nonprofitId) {
      setIndex({});
      return undefined;
    }
    let cancelled = false;

    void (async () => {
      try {
        const res = await programsApi.list(nonprofitId);
        // The domain returns an invoke envelope: { data: { programs: [...] } }.
        const payload = (res as { data?: { programs?: unknown } } | null)?.data;
        const programs = indexRowsByName(payload?.programs);
        if (!cancelled) setIndex((prev) => ({ ...prev, program: programs }));
      } catch {
        // A failed lookup is not an error the reader should see: the pills simply
        // keep their kind labels.
        if (!cancelled) setIndex((prev) => prev);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const value = useMemo(() => index, [index]);
  return (
    <PhilCitationNamesContext.Provider value={value}>{children}</PhilCitationNamesContext.Provider>
  );
}
