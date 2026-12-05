import { describe, expect, it } from 'vitest';
import { BTN, PadReader, deadzone, nextFocus, padToInput, type PadAim } from '../src/gamepad';

function fakePad(axes: number[], pressed: number[] = [], values: Record<number, number> = {}) {
  const buttons = Array.from({ length: 17 }, (_, i) => {
    const v = values[i] ?? (pressed.includes(i) ? 1 : 0);
    return { pressed: v > 0.5, value: v };
  });
  return { connected: true, id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', mapping: 'standard', axes, buttons };
}

const ctx = { px: 0, py: 0, inVehicle: false, jeep: false, targets: [] as { x: number; y: number }[], range: 800 };

describe('controller', () => {
  it('zona moartă taie derivele mici și păstrează direcția', () => {
    expect(deadzone(0.1, -0.1)).toEqual([0, 0]);
    const [x, y] = deadzone(1, 0);
    expect(x).toBeCloseTo(1);
    expect(y).toBe(0);
  });

  it('manetele mișcă și țintesc, RT trage, A apasă o singură dată', () => {
    const r = new PadReader();
    const aim: PadAim = { angle: 0, sprint: false };
    r.poll([fakePad([0, -1, 1, 0], [BTN.A], { [BTN.RT]: 0.9 })]);
    const a = padToInput(r, aim, ctx).input;
    expect(a.my).toBeLessThan(-0.9);
    expect(a.fire).toBe(true);
    expect(a.firePressed).toBe(true);
    expect(a.interact).toBe(true);
    expect(a.aimX).toBeGreaterThan(100);
    expect(Math.abs(a.aimY)).toBeLessThan(1);
    r.poll([fakePad([0, -1, 1, 0], [BTN.A], { [BTN.RT]: 0.9 })]);
    const b = padToInput(r, aim, ctx).input;
    expect(b.interact).toBe(false);
    expect(b.firePressed).toBe(false);
    expect(b.fire).toBe(true);
    expect(r.active).toBe(true);
  });

  it('clic pe maneta stângă pornește sprintul, oprirea îl anulează', () => {
    const r = new PadReader();
    const aim: PadAim = { angle: 0, sprint: false };
    r.poll([fakePad([1, 0, 0, 0], [BTN.LS])]);
    expect(padToInput(r, aim, ctx).input.sprint).toBe(true);
    r.poll([fakePad([1, 0, 0, 0])]);
    expect(padToInput(r, aim, ctx).input.sprint).toBe(true);
    r.poll([fakePad([0, 0, 0, 0])]);
    expect(padToInput(r, aim, ctx).input.sprint).toBe(false);
  });

  it('în vehicul: RT accelerează, LT frânează, A coboară', () => {
    const r = new PadReader();
    r.poll([fakePad([0.8, 0, 0, 0], [BTN.A], { [BTN.RT]: 1 })]);
    const inp = padToInput(r, { angle: 0, sprint: false }, { ...ctx, inVehicle: true }).input;
    expect(inp.my).toBe(-1);
    expect(inp.mx).toBeGreaterThan(0.6);
    expect(inp.interact).toBe(true);
    expect(inp.fire).toBe(false);
  });

  it('ajutorul la țintire se lipește de inamicul aproape aliniat', () => {
    const r = new PadReader();
    r.poll([fakePad([0, 0, 1, 0])]);
    const inp = padToInput(r, { angle: 0, sprint: false }, { ...ctx, targets: [{ x: 300, y: 40 }, { x: 0, y: 300 }] }).input;
    expect(inp.aimX).toBeCloseTo(300);
    expect(inp.aimY).toBeCloseTo(40);
  });

  it('navigarea prin meniu alege vecinul din direcția cerută', () => {
    const items = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 100 }, { x: 200, y: 100 }];
    expect(nextFocus(items, items[0], 1, 0)).toBe(1);
    expect(nextFocus(items, items[0], 0, 1)).toBe(2);
    expect(nextFocus(items, items[3], -1, 0)).toBe(2);
    expect(nextFocus(items, items[0], -1, 0)).toBe(-1);
  });
});

describe('mesaje pentru controller', () => {
  it('tastele din sfaturi devin butoane', async () => {
    const { padText } = await import('../src/render/hud');
    expect(padText('W/S: accelerezi și frânezi, A/D: direcția. Apasă E ca să cobori din barcă.')).toBe('RT/LT: accelerezi și frânezi, maneta stângă: direcția. Apasă A ca să cobori din barcă.');
    expect(padText('Ghemuiește-te (C) în iarba înaltă')).toBe('Ghemuiește-te (B) în iarba înaltă');
    expect(padText('Atacă din spate cu F, în liniște.')).toBe('Atacă din spate cu Y, în liniște.');
  });
});
