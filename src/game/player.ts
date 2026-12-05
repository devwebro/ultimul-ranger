import { angDiff, dist, turnTo } from '../core/math';
import { T, TP } from '../world/tiles';
import type { Game } from './game';
import type { Enemy, Input, Player } from './types';
import { WEAPONS, type Slot, type WeaponId } from './weapons';

export function currentWeapon(p: Player): WeaponId {
  if (p.slot === 'side' && p.side) return p.side;
  if (p.slot === 'main' && p.main) return p.main;
  return 'knife';
}

export function startReload(g: Game): boolean {
  const p = g.player;
  const wid = currentWeapon(p);
  const def = WEAPONS[wid];
  if (!def.ammo || p.reloadT > 0) return false;
  const mag = p.mags[wid] ?? 0;
  if (mag >= def.mag) return false;
  if (p.ammo[def.ammo] <= 0 && !g.infiniteAmmo) return false;
  p.reloadT = def.reload;
  g.emit({ type: 'reload', weapon: wid });
  return true;
}

function finishReload(g: Game) {
  const p = g.player;
  const wid = currentWeapon(p);
  const def = WEAPONS[wid];
  if (!def.ammo) return;
  const mag = p.mags[wid] ?? 0;
  if (g.infiniteAmmo) {
    p.mags[wid] = def.mag;
    return;
  }
  const take = Math.min(def.mag - mag, p.ammo[def.ammo]);
  p.ammo[def.ammo] -= take;
  p.mags[wid] = mag + take;
}

function switchSlot(p: Player, s: Slot) {
  if (s === p.slot) return;
  if (s === 'side' && !p.side) return;
  if (s === 'main' && !p.main) return;
  p.slot = s;
  p.reloadT = 0;
  p.cooldown = Math.max(p.cooldown, 0.25);
}

function melee(g: Game) {
  const p = g.player;
  if (p.meleeT > 0) return;
  p.meleeT = 0.42;
  let best: Enemy | null = null, bd = 46;
  for (const e of g.enemies) {
    if (e.dead || e.vehicle) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d > bd) continue;
    if (Math.abs(angDiff(p.angle, Math.atan2(e.y - p.y, e.x - p.x))) > 1.1) continue;
    best = e;
    bd = d;
  }
  if (!best) {
    g.emit({ type: 'melee', x: p.x, y: p.y, kill: false });
    return;
  }
  const e = best;
  const behind = Math.abs(angDiff(e.angle, Math.atan2(p.y - e.y, p.x - e.x))) > 1.9;
  const unaware = e.state !== 'combat' && e.aware < 0.9;
  if (behind || unaware) {
    g.damageEnemy(e, 999, p.x, p.y, 'player', true, true);
    g.emit({ type: 'melee', x: e.x, y: e.y, kill: true });
    g.noise(p.x, p.y, 45, 'step', 'player');
  } else {
    g.damageEnemy(e, WEAPONS.knife.dmg, p.x, p.y, 'player', false, true);
    g.emit({ type: 'melee', x: e.x, y: e.y, kill: e.dead });
    g.noise(p.x, p.y, 90, 'step', 'player');
  }
}

function fire(g: Game, wid: WeaponId) {
  const p = g.player;
  const def = WEAPONS[wid];
  const mag = p.mags[wid] ?? 0;
  if (!g.infiniteAmmo) p.mags[wid] = mag - 1;
  const moveF = p.sprinting ? 2.2 : p.moving > 0.2 ? 1.4 : 1;
  const spread = def.spread * (p.crouch ? 0.65 : 1) * moveF + p.recoil;
  for (let i = 0; i < def.pellets; i++) {
    const r = (g.rng.next() + g.rng.next() - 1) * spread;
    g.spawnBullet(p.x, p.y, p.angle + r, def, 'player', 0);
  }
  p.recoil = Math.min(0.18, p.recoil + def.recoil * 0.35);
  p.cooldown = 1 / def.rate;
  g.stats.shots++;
  g.noise(p.x, p.y, def.noise, 'shot', 'player');
  if (def.noise > 200) p.lastLoudShot = g.time;
  g.emit({ type: 'shot', x: p.x + Math.cos(p.angle) * (def.len + 8), y: p.y + Math.sin(p.angle) * (def.len + 8), weapon: wid, angle: p.angle, team: 'player' });
  if ((p.mags[wid] ?? 0) <= 0) startReload(g);
}

export function updatePlayer(g: Game, input: Input, dt: number) {
  const p = g.player;
  if (p.dead) return;
  p.cooldown -= dt;
  p.hurtT -= dt;
  p.meleeT -= dt;
  p.healT -= dt;
  p.recoil = Math.max(0, p.recoil - dt * 0.45);
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) finishReload(g);
  }
  if (input.heal && p.medkits > 0 && p.hp < p.maxHp && p.healT <= 0) {
    p.medkits--;
    p.hp = Math.min(p.maxHp, p.hp + 50);
    p.healT = 1;
    g.emit({ type: 'pickup', label: 'Te-ai bandajat (+50 viață)' });
  }
  p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);

  const v = p.vehicle;
  if (v) {
    p.x = v.x;
    p.y = v.y;
    p.moving = Math.abs(v.speed) / 120;
    p.crouch = false;
    p.sprinting = false;
    if (v.kind === 'jeep' && !v.dead) {
      const a = Math.atan2(input.aimY - v.y, input.aimX - v.x);
      v.turretAngle = turnTo(v.turretAngle, a, 7 * dt);
      v.mountedCd -= dt;
      if (input.fire && v.mountedCd <= 0) {
        const def = WEAPONS.mounted;
        v.mountedCd = 1 / def.rate;
        const tx = v.x - Math.cos(v.angle) * 8, ty = v.y - Math.sin(v.angle) * 8;
        const r = (g.rng.next() + g.rng.next() - 1) * def.spread;
        g.spawnBullet(tx, ty, v.turretAngle + r, def, 'player', 0);
        g.stats.shots++;
        g.noise(v.x, v.y, def.noise, 'shot', 'player');
        p.lastLoudShot = g.time;
        g.emit({ type: 'shot', x: tx + Math.cos(v.turretAngle) * 26, y: ty + Math.sin(v.turretAngle) * 26, weapon: 'mounted', angle: v.turretAngle, team: 'player' });
      }
    }
    return;
  }

  // arme
  if (input.slot) switchSlot(p, input.slot);
  if (input.cycle) {
    const order: Slot[] = ['melee', 'side', 'main'].filter((s) => s === 'melee' || (s === 'side' && p.side) || (s === 'main' && p.main)) as Slot[];
    const i = order.indexOf(p.slot);
    switchSlot(p, order[(i + (input.cycle > 0 ? 1 : order.length - 1)) % order.length]);
  }

  // mișcare
  let mx = input.mx, my = input.my;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  if (input.crouch) p.crouch = !p.crouch;
  p.sprinting = input.sprint && len > 0.1;
  if (p.sprinting) p.crouch = false;
  const wid = currentWeapon(p);
  const def = WEAPONS[wid];
  const tile = g.grid.tileAt(p.x, p.y);
  let speed = p.crouch ? 72 : p.sprinting ? 200 : 125;
  speed *= Math.max(0.45, TP[tile].speed) * def.weight * (p.reloadT > 0 ? 0.85 : 1);
  const k = Math.min(1, 14 * dt);
  p.vx += (mx * speed - p.vx) * k;
  p.vy += (my * speed - p.vy) * k;
  g.moveActor(p, p.vx * dt, p.vy * dt);
  const sp = Math.hypot(p.vx, p.vy);
  p.moving = sp / 125;
  p.walk += dt * sp * 0.075;
  if (p.moving > 0.15) {
    p.stepT -= dt;
    if (p.stepT <= 0) {
      p.stepT = p.sprinting ? 0.28 : p.crouch ? 0.55 : 0.38;
      const water = tile === T.SHALLOW || tile === T.MUD;
      if (!p.crouch) g.noise(p.x, p.y, p.sprinting ? 170 : water ? 90 : 55, 'step', 'player');
      g.emit({ type: 'step', x: p.x, y: p.y, water });
    }
  }

  // tragere
  if (input.knife) melee(g);
  else if (wid === 'knife') {
    if (input.firePressed) melee(g);
  } else {
    if (input.reload) startReload(g);
    const want = def.auto ? input.fire : input.firePressed;
    if (want && p.cooldown <= 0 && p.reloadT <= 0) {
      if ((p.mags[wid] ?? 0) <= 0) {
        if (!startReload(g)) {
          g.emit({ type: 'empty' });
          p.cooldown = 0.35;
        }
      } else fire(g, wid);
    }
  }
  if (input.grenade && p.grenades > 0 && p.cooldown <= 0) {
    p.grenades--;
    p.cooldown = 0.6;
    g.throwGrenade(p.x, p.y, input.aimX, input.aimY, 'player', 0);
  }
}
