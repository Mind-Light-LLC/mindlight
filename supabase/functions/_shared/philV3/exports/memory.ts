/**
 * Phil public surface: memory (graph projection, owner export bundle and its completeness
 * manifest). Split out of `../mod.ts`, which re-exports it in place; the lists and comments are
 * verbatim and the module specifiers only gained a `../`.
 */

// Memory graph projection (slice 4.3): the structural entity/relation graph derived
// over the memory assertions + field facts (a rebuildable cache, re-derivable from the
// durable content). The pure deriver + its caps; the rebuild I/O lives in
// memoryGraph/rebuild.ts (relocated from phil so phil-ops can trigger it).
// Multi-hop recall reads these edges.
export {
  DEFAULT_GRAPH_DERIVE_CAPS,
  deriveMemoryGraphEdges,
  EDGE_TYPE_WEIGHT,
} from '../memoryGraph/deriver.ts';
export type {
  DerivedMemoryEdge,
  MemoryEdgeType,
  MemoryGraphDeriveCaps,
  MemoryGraphNode,
  MemoryNodeKind,
} from '../memoryGraph/types.ts';
export { createMemoryGraphPort, type RebuildGraphResult } from '../memoryGraph/rebuild.ts';
// Memory Bundle (the owner export slice): the JSON-LD owner export shapes per
// MEMORY_ARCHITECTURE.md section 3 (the per-memory Memory Assertion) + section 7 (the
// owner bundle envelope), plus the PURE, deterministic assembly. The I/O seam (the read
// over the substrate) lives in the phil Memory Port (`phil/lib/memoryExport.ts`),
// which uses `mapRowToAssertion` + `buildMemoryBundle`. `integrity.proof` (VC signing)
// is deferred to a later slice; the storage/bucket delivery + an authed surface are a
// separate follow-up. No `proof` is emitted here.
export {
  buildMemoryBundle,
  mapRowToAssertion,
  MEMORY_JSONLD_CONTEXT,
  orgDid,
} from '../memoryBundle.ts';
export type {
  MemoryAssertionIntegrity,
  MemoryAssertionJsonLd,
  MemoryAssertionLifecycle,
  MemoryAssertionProvenance,
  MemoryAssertionSubject,
  MemoryAssertionTemporal,
  MemoryAssertionType,
  MemoryAssertionVerification,
  MemoryBundle,
  MemoryExportOptions,
  MemoryExportScope,
  MemoryLifecycleStatus,
  MemoryProvenanceMethod,
  MemorySubjectScope,
  MemoryVisibility,
  ProvidedOrInferred,
} from '../memoryBundle.ts';
// Memory Bundle completeness manifest + typed export failure (GR-B5a: the export fails
// closed). The manifest is the completeness receipt every bundle carries (rows read,
// per-type counts, SHA-256 checksum over the canonical serialization, declared
// omissions); `MemoryExportResult` is the discriminated result the export I/O seam
// returns instead of the retired empty-on-error bundle.
export {
  buildMemoryExportFailure,
  canonicalMemoriesSerialization,
  computeBundleManifest,
  sha256HexOfString,
} from '../memoryManifest.ts';
export type {
  MemoryBundleChecksum,
  MemoryBundleManifest,
  MemoryExportFailure,
  MemoryExportFailureReason,
  MemoryExportOmission,
  MemoryExportOmissionReason,
  MemoryExportResult,
  MemoryManifestInput,
} from '../memoryManifest.ts';
