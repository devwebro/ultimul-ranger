import { emptyInput, type Input } from './game/types';

/** Butoanele în maparea standard (controller Xbox). */
export const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
} as const;

export interface PadSnapshot {
  axes: number[];
  buttons: number[];
}

/** Zonă moartă radială, cu revenire liniară la 0..1. */
export function deadzone(x: number, y: number, dz = 0.2): [number, number] {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m;
  return [x * k, y * k];
}

interface PadLike {
  connected: boolean;
  mapping?: string;
  id: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** Citește primul controller conectat și ține minte cadrul anterior. */
export class PadReader {
  cur: PadSnapshot | null = null;
  prev: PadSnapshot | null = null;
  id = '';
  /** a fost folosit controllerul recent (pentru HUD și țintă) */
  active = false;
  /** momentul ultimei activități (ms) */
  lastAct = -1e9;

  poll(pads: readonly (PadLike | null)[] = typeof navigator !== 'undefined' && navigator.getGamepads ? (navigator.getGamepads() as unknown as (PadLike | null)[]) : []): void {
    const p = pads.find((g) => g && g.connected) ?? null;
    this.prev = this.cur;
    if (!p) {
      this.cur = null;
      this.id = '';
      return;
    }
    this.id = p.id;
    this.cur = { axes: [...p.axes], buttons: p.buttons.map((b) => (b.pressed ? Math.max(b.value, 1) : b.value)) };
    if (this.activity()) {
      this.active = true;
      this.lastAct = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
  }

  get connected(): boolean {
    return this.cur !== null;
  }

  value(b: number): number {
    return this.cur?.buttons[b] ?? 0;
  }

  held(b: number, thr = 0.5): boolean {
    return this.value(b) > thr;
  }

  pressed(b: number, thr = 0.5): boolean {
    return this.held(b, thr) && !((this.prev?.buttons[b] ?? 0) > thr);
  }

  axis(i: number): number {
    return this.cur?.axes[i] ?? 0;
  }

  stick(left: boolean): [number, number] {
    return left ? deadzone(this.axis(0), this.axis(1)) : deadzone(this.axis(2), this.axis(3), 0.25);
  }

  /** A apăsat ceva sau a mișcat o manetă în acest cadru? */
  activity(): boolean {
    if (!this.cur) return false;
    if (this.cur.buttons.some((v, i) => v > 0.5 && !((this.prev?.buttons[i] ?? 0) > 0.5))) return true;
    const [lx, ly] = this.stick(true), [rx, ry] = this.stick(false);
    return Math.hypot(lx, ly) > 0 || Math.hypot(rx, ry) > 0;
  }
}

export interface PadAim {
  /** unghiul de țintire reținut când maneta dreaptă e liberă */
  angle: number;
  /** sprint pornit cu clic pe maneta stângă, oprit când te oprești */
  sprint: boolean;
}

export interface PadContext {
  px: number;
  py: number;
  inVehicle: boolean;
  jeep: boolean;
  /** ținte vizibile pentru ajutorul la țintire */
  targets: { x: number; y: number }[];
  /** distanța maximă a armei curente */
  range: number;
}

/** Transformă controllerul în comenzile jocului. Întoarce și dacă se privește departe (LT). */
export function padToInput(r: PadReader, aim: PadAim, ctx: PadContext): { input: Input; lookFar: boolean } {
  const inp = emptyInput();
  const [lx, ly] = r.stick(true);
  const [rx, ry] = r.stick(false);
  const rMag = Math.hypot(rx, ry);
  let lookFar = false;

  if (ctx.inVehicle) {
    inp.mx = lx;
    inp.my = r.value(BTN.LT) - r.value(BTN.RT);
    inp.brake = r.held(BTN.B);
    if (rMag > 0) aim.angle = Math.atan2(ry, rx);
    inp.fire = ctx.jeep && r.held(BTN.RB);
    inp.firePressed = ctx.jeep && r.pressed(BTN.RB);
    inp.interact = r.pressed(BTN.A);
  } else {
    inp.mx = lx;
    inp.my = ly;
    const lMag = Math.hypot(lx, ly);
    if (r.pressed(BTN.LS)) aim.sprint = !aim.sprint;
    if (lMag < 0.3) aim.sprint = false;
    inp.sprint = aim.sprint;
    if (rMag > 0) aim.angle = Math.atan2(ry, rx);
    else if (lMag > 0.5 && !r.held(BTN.RT, 0.3)) aim.angle = Math.atan2(ly, lx);
    lookFar = r.held(BTN.LT, 0.4);
    inp.fire = r.held(BTN.RT, 0.4);
    inp.firePressed = r.pressed(BTN.RT, 0.4);
    inp.interact = r.pressed(BTN.A);
    inp.crouch = r.pressed(BTN.B);
    inp.reload = r.pressed(BTN.X);
    inp.knife = r.pressed(BTN.Y) || r.pressed(BTN.RS);
    inp.grenade = r.pressed(BTN.RB);
    inp.heal = r.pressed(BTN.UP);
    inp.cycle = (r.pressed(BTN.LB) || r.pressed(BTN.RIGHT) ? 1 : 0) - (r.pressed(BTN.LEFT) ? 1 : 0);
  }

  // punctul țintit: în direcția manetei, cu ajutor ușor spre inamicul cel mai aliniat
  let dist = lookFar ? 520 : 240;
  let a = aim.angle;
  if (!ctx.inVehicle || ctx.jeep) {
    let best = 0.26;
    for (const t of ctx.targets) {
      const d = Math.hypot(t.x - ctx.px, t.y - ctx.py);
      if (d > ctx.range || d < 20) continue;
      let diff = Math.atan2(t.y - ctx.py, t.x - ctx.px) - aim.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const tol = 0.26 * Math.min(1, 220 / d) + 0.05;
      if (Math.abs(diff) < Math.min(best, tol)) {
        best = Math.abs(diff);
        a = aim.angle + diff;
        dist = d;
      }
    }
  }
  inp.aimX = ctx.px + Math.cos(a) * dist;
  inp.aimY = ctx.py + Math.sin(a) * dist;
  return { input: inp, lookFar };
}

/** Navigare spațială prin butoanele vizibile (meniuri cu controllerul). */
export function nextFocus(items: { x: number; y: number }[], from: { x: number; y: number } | null, dx: number, dy: number): number {
  if (items.length === 0) return -1;
  if (!from) return 0;
  let best = -1, bs = Infinity;
  // întâi vecinii dintr-un con de 45 de grade, apoi oricare din direcția cerută
  for (const cone of [true, false]) {
    items.forEach((it, i) => {
      const vx = it.x - from.x, vy = it.y - from.y;
      const along = vx * dx + vy * dy;
      if (along <= 4) return;
      const across = Math.abs(vx * dy - vy * dx);
      if (cone && across > along) return;
      const score = along + across * 2.5;
      if (score < bs) {
        bs = score;
        best = i;
      }
    });
    if (best >= 0) break;
  }
  return best;
}
