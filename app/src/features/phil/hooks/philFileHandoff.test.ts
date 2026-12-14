import { afterEach, describe, expect, it } from 'vitest';
import {
  clearPhilFileHandoff,
  hasPhilFileHandoff,
  stagePhilFileHandoff,
  takePhilFileHandoff,
} from './philFileHandoff';

const receipt = () => new File(['%PDF'], 'Ortiz_gift_receipt.pdf', { type: 'application/pdf' });

describe('philFileHandoff', () => {
  afterEach(() => clearPhilFileHandoff());

  it('holds a picked file until the sheet takes it, once', () => {
    const file = receipt();
    stagePhilFileHandoff(file, 1_000);
    expect(hasPhilFileHandoff(1_500)).toBe(true);
    expect(takePhilFileHandoff(1_500)).toBe(file);
    expect(takePhilFileHandoff(1_600)).toBeNull();
    expect(hasPhilFileHandoff(1_600)).toBe(false);
  });

  it('drops a file nobody took within a minute', () => {
    stagePhilFileHandoff(receipt(), 0);
    expect(hasPhilFileHandoff(60_001)).toBe(false);
    expect(takePhilFileHandoff(60_001)).toBeNull();
  });

  it('keeps only the latest pick', () => {
    const first = receipt();
    const second = new File(['x'], 'photo.png', { type: 'image/png' });
    stagePhilFileHandoff(first, 0);
    stagePhilFileHandoff(second, 10);
    expect(takePhilFileHandoff(20)).toBe(second);
  });

  it('is empty after clear', () => {
    stagePhilFileHandoff(receipt(), 0);
    clearPhilFileHandoff();
    expect(takePhilFileHandoff(1)).toBeNull();
  });
});
