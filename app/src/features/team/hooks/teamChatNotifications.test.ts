import { describe, it, expect } from 'vitest';
import { formatChannelLabel } from '../utils/formatChannelLabel';
import { sumUnreadCounts } from './teamChatNotifications';

describe('formatChannelLabel', () => {
  it('maps general to Team Chat without hash prefix', () => {
    expect(formatChannelLabel('general')).toBe('Team Chat');
    expect(formatChannelLabel(null)).toBe('Team Chat');
  });

  it('title-cases hyphenated channel slugs', () => {
    expect(formatChannelLabel('fundraising-updates')).toBe('Fundraising Updates');
  });

  it('returns DM names as-is', () => {
    expect(formatChannelLabel('Alex Rivera', true)).toBe('Alex Rivera');
  });
});

describe('sumUnreadCounts', () => {
  it('sums channel unread counts', () => {
    expect(sumUnreadCounts({ a: 2, b: 3 })).toBe(5);
    expect(sumUnreadCounts({})).toBe(0);
  });
});
