import { describe, expect, it } from 'vitest';
import { resolveBlueprintOption, resolveTemplateDraft } from './templatesExpanded';

describe('templatesExpanded', () => {
  it('resolves a blueprint option and builds a valid program draft', () => {
    const option = resolveBlueprintOption('');
    const draft = resolveTemplateDraft(option, 'full');
    expect(option.id).toBeTruthy();
    expect(draft.name).toBeTruthy();
  });
});
