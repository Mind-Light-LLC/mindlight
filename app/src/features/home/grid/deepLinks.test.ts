import { describe, expect, it } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import { resolveWorkspaceId } from '@config/workspaceDescriptors';
import { homeCardForTabId } from './deepLinks';

/** Ids that open the page: Home itself, a card Home does not hold, a deeper address, other pages. */
const PAGE_IDS =
  'home home: home:runway home:Waiting home:waiting:open phil grants:library donors:today';

describe('homeCardForTabId', () => {
  it.each([...WORKSPACE_CARD_KEYS.home])(
    'opens the %s card, and the router mounts Home',
    (card) => {
      expect(homeCardForTabId(`home:${card}`)).toEqual({ card });
      expect(homeCardForTabId(` home: ${card} `)).toEqual({ card });
      expect(resolveWorkspaceId(`home:${card}`)).toBe('home');
    },
  );

  it.each([null, undefined, '', 'financials:spending:inbox', ...PAGE_IDS.split(' ')])(
    'opens the page itself for %s',
    (tabId) => expect(homeCardForTabId(tabId)).toBeNull(),
  );
});
