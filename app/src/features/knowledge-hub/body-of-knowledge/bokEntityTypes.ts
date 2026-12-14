/**
 * Clickable Body of Knowledge entities. Types only: the composer and the
 * memory-attach step both need this shape, and keeping it here avoids a cycle.
 */
import type { MemoryFacetId } from '../memories/memoryFacets';
import type { BokSource } from './bokSections';

export type BokEntityKind =
  'person' | 'program' | 'identity' | 'grant' | 'funding' | 'impact' | 'note';

export interface BokEntityField {
  label: string;
  value: string;
}

export interface BokEntity {
  id: string;
  kind: BokEntityKind;
  title: string;
  subtitle: string | null;
  blurb: string | null;
  imageUrl: string | null;
  fields: BokEntityField[];
  source: BokSource;
  provenance?: 'provided' | 'inferred' | null;
  memoryId?: string;
  entityVersion?: number | null;
  /** Used to attach memories by name. Null for generic rows (gifts, mission). */
  matchKey: string | null;
  memoryIds: string[];
}

export interface BokEntitySection {
  id: MemoryFacetId;
  heading: string;
  blurb: string;
  entities: BokEntity[];
}
