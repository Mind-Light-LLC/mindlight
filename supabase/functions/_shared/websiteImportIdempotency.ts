/**
 * Stable idempotency keys for website-import → program-create (Deno Edge).
 */

export async function buildWebsiteImportProgramIdempotencyKey(
  nonprofitId: string,
  orchestrationRunId: string,
  programName: string,
): Promise<string> {
  const norm = programName.toLowerCase().trim().replace(/\s+/g, ' ');
  const payload = `${nonprofitId}|${orchestrationRunId}|${norm}`;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const hex = Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `ml_webimp_${hex.slice(0, 48)}`;
}
