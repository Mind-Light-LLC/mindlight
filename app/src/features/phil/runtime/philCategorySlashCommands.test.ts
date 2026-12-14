import { describe, expect, it } from 'vitest';
import { PHIL_CATEGORY_SLASH_COMMANDS, getCategorySlashCommand } from './philCategorySlashCommands';

describe('philCategorySlashCommands', () => {
  it('ships /grants as the sole Wave 1 active category', () => {
    const ids = PHIL_CATEGORY_SLASH_COMMANDS.map((command) => command.id);
    expect(ids).toEqual(['grants']);
  });

  it('hard-routes /grants to the grants workspace mode', () => {
    const grants = getCategorySlashCommand('grants');
    expect(grants).not.toBeNull();
    expect(grants?.modeKey).toBe('grants');
  });

  it('returns null for an unknown id', () => {
    expect(getCategorySlashCommand('not-a-category')).toBeNull();
    expect(getCategorySlashCommand('')).toBeNull();
  });

  it('uses no em dash in any label or goal (house style)', () => {
    for (const command of PHIL_CATEGORY_SLASH_COMMANDS) {
      expect(command.label).not.toContain('-');
      expect(command.goal).not.toContain('-');
    }
  });

  it('keeps the discovery-to-mode indirection explicit if discovery is added later', () => {
    // Guardrail: the visible token is /discovery but the routed mode is
    // discovery-map. When discovery is activated in Wave 3, this must hold.
    const discovery = getCategorySlashCommand('discovery');
    if (discovery) {
      expect(discovery.modeKey).toBe('discovery-map');
    } else {
      // Not yet active in Wave 1; nothing to assert.
      expect(discovery).toBeNull();
    }
  });
});
