import { afterEach, describe, expect, it } from 'vitest';
import {
  buildPortalColumnStyle,
  sidePortalStyles,
  syncPhilSheetWithSidePortal,
} from './sidePortalStyles';

describe('sidePortalStyles', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('builds desktop flex order 10 column and compact fixed sheet styles', () => {
    const desktop = buildPortalColumnStyle(false, false, false);
    expect(desktop.order).toBe(10);
    expect(desktop.width).toBe('540px');

    const wide = buildPortalColumnStyle(true, false, false);
    expect(wide.width).toBe('760px');

    const compact = buildPortalColumnStyle(false, true, true);
    expect(compact.position).toBe('absolute');
    expect(compact.width).toBe('100%');
    expect(sidePortalStyles.tabButton(true).fontWeight).toBe(700);
    expect('openerButton' in sidePortalStyles).toBe(false);
  });

  it('enlarges and shifts the Phil island sheet and condenses the pill bar left of the Side Portal on desktop, cleaning up on close', () => {
    const scrim = document.createElement('button');
    scrim.setAttribute('aria-label', 'Close Phil');
    const sheet = document.createElement('div');
    sheet.setAttribute('data-testid', 'phil-island-sheet');
    const bar = document.createElement('div');
    bar.setAttribute('data-testid', 'phil-island-bar');
    const addBtn = document.createElement('button');
    addBtn.setAttribute('data-testid', 'phil-island-add-file');
    const field = document.createElement('textarea');
    field.setAttribute('data-testid', 'phil-island-field');
    bar.append(addBtn, field);
    document.body.append(scrim, sheet, bar);

    syncPhilSheetWithSidePortal(460, false);
    expect(sheet.style.left).toBe('calc(50vw - 230px)');
    expect(sheet.style.width).toBe('780px');
    expect(sheet.style.maxWidth).toBe('calc(100vw - 500px)');
    expect(scrim.style.right).toBe('460px');
    expect(bar.style.left).toBe('calc(50% - 130px)');
    expect(bar.style.width).toBe('420px');
    expect(bar.style.maxWidth).toBe('calc(100vw - 708px)');
    expect(bar.style.minHeight).toBe('46px');
    expect(addBtn.style.width).toBe('34px');
    expect(field.style.minHeight).toBe('34px');

    syncPhilSheetWithSidePortal(0, false);
    expect(sheet.style.left).toBe('');
    expect(scrim.style.right).toBe('');
    expect(bar.style.left).toBe('');
    expect(bar.style.maxWidth).toBe('');
    expect(addBtn.style.width).toBe('');
    expect(field.style.minHeight).toBe('');
  });
});
