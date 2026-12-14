import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(path.join(__dirname, 'sceneChrome.module.css'), 'utf8');

function ruleBody(selector: string): string {
  const start = CSS.lastIndexOf(`\n${selector} {`);
  expect(start).toBeGreaterThan(-1);
  return CSS.slice(CSS.indexOf('{', start) + 1, CSS.indexOf('\n}', start));
}

describe('v8 sceneChrome light gray morning rail, dark evening rail, and neutral gray workspace palette', () => {
  it('styles the morning v8 left navigation bar light gray with crisp dark ink', () => {
    const railBlock = ruleBody(
      ".frameRoot[data-v8-shell='true'][data-ml-scene='morning'] :global(#scene-rail-phone-nav)",
    );
    expect(railBlock).toContain('--v8r-bg: #ebedf0;');
    expect(railBlock).toContain('--v8r-ink: #09090b;');
    expect(railBlock).toContain('--scn-ink: #09090b;');
    expect(railBlock).toContain('color-scheme: light;');
  });

  it('styles the evening v8 left navigation bar neutral dark gray with crisp white text', () => {
    const railBlock = ruleBody(
      ".frameRoot[data-v8-shell='true'][data-ml-scene='evening'] :global(#scene-rail-phone-nav)",
    );
    expect(railBlock).toContain('--v8r-bg: #141418;');
    expect(railBlock).toContain('--v8r-ink: #ffffff;');
    expect(railBlock).toContain('--scn-ink: #ffffff;');
    expect(railBlock).toContain('color-scheme: dark;');
  });

  it('defines distinct colored icon tiles for More workspaces alongside primary workspaces', () => {
    for (const cw of ['events', 'campaigns', 'team', 'team-chat', 'verification']) {
      expect(CSS).toContain(`[data-cw='${cw}']`);
    }
  });

  it('keeps the account flyout container dark-on-light so dropdown initials stay legible', () => {
    const userMenuBlock = ruleBody(
      ".frameRoot[data-v8-shell='true'] :global(#scene-rail-phone-nav) [data-user-menu-root='true']",
    );
    expect(userMenuBlock).toContain('--ml-color-text-primary: #09090b;');
  });

  it('uses neutral dark gray in the workspace sky and evening native container without warm brown', () => {
    const skyEvening = ruleBody('.skyEvening');
    expect(skyEvening).toContain('#16161a');
    expect(skyEvening).toContain('#18181c');
    expect(skyEvening).toContain('#1b1b20');
    expect(skyEvening).not.toMatch(/#14110b|#1c160c|#0f0d07/i);

    const eveningSurface = ruleBody(
      ".frameRoot[data-v8-shell='true'][data-ml-scene='evening'] [data-scene-native='true']",
    );
    expect(eveningSurface).toContain('--ml-elev-0: #17171b;');
    expect(eveningSurface).toContain('--ml-color-text-primary: #ffffff;');
  });
});
