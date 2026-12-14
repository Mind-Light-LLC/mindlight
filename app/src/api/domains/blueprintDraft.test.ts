import { describe, expect, it } from 'vitest';
import { fetchOrgUnderstanding, requestBlueprintDraft } from './blueprintDraft';

describe('blueprintDraft', () => {
  it('returns fail-soft error when nonprofitId is empty', async () => {
    const res = await fetchOrgUnderstanding('');
    expect(res.ok).toBe(false);
    expect(res.understanding).toBeNull();
  });

  it('returns fail-soft error when requestBlueprintDraft has empty nonprofitId', async () => {
    const res = await requestBlueprintDraft({ nonprofitId: '', mode: 'fundraising' });
    expect(res.ok).toBe(false);
    expect(res.draft).toBeNull();
  });
});
