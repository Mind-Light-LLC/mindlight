/**
 * Canonical dual-runtime contracts shared across the web application and Deno Edge.
 *
 * Every relative import in this package carries an explicit .ts extension, and
 * nothing here imports from application directories or npm packages.
 *
 * Never write a quoted relative import specifier in a comment inside this package:
 * the Supabase CLI scans comments for specifiers and rejects paths above repo root.
 */

export * from './src/ontology.ts';
export * from './src/programCaseV1.ts';
export * from './src/programSpecV1.ts';
export * from './src/operatingScaleClassifier.ts';
export * from './src/philOutcome.ts';
export * from './src/lamSchema.ts';
export * from './src/lamTargets.ts';
export * from './src/lamRiskPolicy.ts';
export * from './src/philCitation.ts';
export * from './src/philEnvelope.ts';
