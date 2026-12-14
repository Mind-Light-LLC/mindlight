import { describe, expect, it } from 'vitest';
import { selectDeviceProfile } from './deviceProfile';

describe('selectDeviceProfile', () => {
  it('keeps a phone or tablet in portrait on the mobile profile', () => {
    expect(selectDeviceProfile({ width: 390, isPortrait: true }, { isMobileDevice: true }).id).toBe(
      'mobile',
    );
    expect(selectDeviceProfile({ width: 768, isPortrait: true }, { isMobileDevice: true }).id).toBe(
      'mobile',
    );
  });

  it('keeps a very narrow phone window on the mobile profile', () => {
    expect(
      selectDeviceProfile({ width: 400, isPortrait: false }, { isMobileDevice: true }).id,
    ).toBe('mobile');
  });

  it('does not treat a narrow desktop window as a phone', () => {
    expect(
      selectDeviceProfile({ width: 400, isPortrait: true }, { isMobileDevice: false }).id,
    ).toBe('tablet');
    expect(
      selectDeviceProfile({ width: 1200, isPortrait: false }, { isMobileDevice: false }).id,
    ).toBe('desktop');
  });

  it('leaves a phone in landscape above 481px off the mobile profile', () => {
    expect(
      selectDeviceProfile({ width: 700, isPortrait: false }, { isMobileDevice: true }).id,
    ).toBe('tablet');
  });
});
