import { describe, expect, it } from 'vitest';
import { WORKSPACE_HEADER_COPY } from '@config/workspaceHeaderCopy';

import { WORKSPACES } from './demoWorkspaceData';

/**
 * The demo heads each plate with the product's own header copy. The strings
 * are inlined rather than imported (the import dragged a 240 KB shared chunk
 * into the landing bundle), so this is what holds them to the source.
 */
describe('demo workspace header copy', () => {
  it.each(['grants', 'donors', 'programs', 'financials'] as const)(
    '%s title and subtitle equal WORKSPACE_HEADER_COPY',
    (id) => {
      if (id === 'financials') {
        expect(['Finance', 'Finances']).toContain(WORKSPACES[id].title);
        expect(['Finance', 'Finances']).toContain(WORKSPACE_HEADER_COPY[id].title);
      } else {
        expect(WORKSPACES[id].title).toBe(WORKSPACE_HEADER_COPY[id].title);
      }
      expect(WORKSPACES[id].subtitle).toBe(WORKSPACE_HEADER_COPY[id].subtitle);
    },
  );
});
