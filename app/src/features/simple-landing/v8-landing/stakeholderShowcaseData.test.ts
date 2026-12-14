import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import {
  SHOWCASE_ROLE_PROFILES,
  STAKEHOLDER_SHOWCASE_TABS,
  buildShowcaseRoomCards,
  createCustomShowcaseRoom,
  getShowcaseMetric,
  runCsvStorePreview,
} from './stakeholderShowcaseData';

describe('stakeholderShowcaseData', () => {
  it('routes nonprofit CTA to /onboarding and builds room cards and CSV previews', () => {
    expect(STAKEHOLDER_SHOWCASE_TABS[0]).toMatchObject({
      kind: 'nonprofit',
      signupHref: '/onboarding',
    });
    expect(SHOWCASE_ROLE_PROFILES.corporate.principalName).toBeTruthy();

    const homeRoom = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0];
    const cards = buildShowcaseRoomCards('board', homeRoom.key, {}, []);
    expect(cards.length).toBeGreaterThan(0);
    expect(getShowcaseMetric('board', cards[0].definition.key).stat).toBeTruthy();

    const custom = createCustomShowcaseRoom('Pantry Partners', 'describe');
    expect(custom.cards).toHaveLength(1);
    expect(runCsvStorePreview('Partner,Amount\nCivic,$500').rows).toHaveLength(1);
  });
});
