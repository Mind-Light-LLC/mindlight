/** Canonical production origin for share/embed snippets (overridable in staging). */
export function publicGivingCanonicalOrigin(): string {
  const raw = import.meta.env.VITE_PUBLIC_GIVING_SITE_ORIGIN as string | undefined;
  if (raw && /^https?:\/\//i.test(raw)) return raw.replace(/\/$/, '');
  return 'https://mindlight.studio';
}

export function buildHostedGivingUrl(
  nonprofitId: string,
  campaignId: string,
  opts?: { embed?: boolean; layout?: string | null },
): string {
  const origin = publicGivingCanonicalOrigin();
  const path = `/donate/${encodeURIComponent(nonprofitId)}/${encodeURIComponent(campaignId)}`;
  const u = new URL(`${origin}${path}`);
  if (opts?.embed) u.searchParams.set('embed', '1');
  if (opts?.layout) u.searchParams.set('layout', String(opts.layout));
  return u.toString();
}

export function buildEmbedIframeSnippet(nonprofitId: string, campaignId: string): string {
  const src = buildHostedGivingUrl(nonprofitId, campaignId, { embed: true });
  const title = 'Donate — Mind Light';
  return `<iframe title="${title}" src="${src}" style="width:100%;min-height:720px;border:0" loading="lazy"></iframe>`;
}

export function buildCampaignEntitySig(entities: ReadonlyArray<{ entity_id: string }>): string {
  return [...entities.map((e) => e.entity_id)].sort().join('|').slice(0, 240);
}
