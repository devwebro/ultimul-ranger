import { describe, expect, it } from 'vitest';
import { passBoat, passDrive, passWalk } from '../src/core/grid';
import { dist, type Vec } from '../src/core/math';
import { Game } from '../src/game/game';
import { MISSIONS } from '../src/game/missions';
import { emptyInput, type Input } from '../src/game/types';
import { VEH } from '../src/game/vehicles';
import { generateWorld } from '../src/world/gen';

const world = generateWorld();
const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DEBUG = !!ENV.SIMDEBUG;

function checkFinite(g: Game) {
  for (const e of g.enemies) if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) throw new Error('NaN la inamic ' + e.kind);
  for (const v of g.vehicles) if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.speed)) throw new Error('NaN la vehicul ' + v.kind);
  const p = g.player;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error('NaN la jucător');
  for (const v of g.vehicles) if (v.x < 0 || v.y < 0 || v.x > 6400 || v.y > 6400) throw new Error('vehicul în afara hărții');
}

/** Bot simplu: merge pe drumul calculat spre obiectiv, interacționează și trage. Jucătorul e invulnerabil. */
export function playMission(index: number, maxT = 1100) {
  const g = new Game(world, index, 3);
  g.godMode = true;
  g.infiniteAmmo = true;
  const p = g.player;
  if (index !== 3 && index !== 4) {
    p.main = 'rifle';
    p.mags.rifle = 30;
    p.slot = 'main';
  }
  const dt = 1 / 30;
  let path: Vec[] | null = null;
  let pathIdx = 0;
  let pathGoal: Vec | null = null;
  let repathT = 0;
  let lastPos = { x: p.x, y: p.y };
  let stuckT = 0;
  let toggle = false;
  let wiggle = 0;
  while (g.state === 'playing' && g.time < maxT) {
    const inp: Input = emptyInput();
    toggle = !toggle;
    const o = g.currentObjective();
    const targets = g.objectiveTargets();
    let tgt: Vec | null = null;
    for (const t of targets) if (!tgt || dist(p.x, p.y, t.x, t.y) < dist(p.x, p.y, tgt.x, tgt.y)) tgt = t;
    // după ce am pus încărcăturile, fugim spre următorul punct
    if (o && o.kind === 'destroy' && (o.tag === 'tank' || o.tag === 'antenna')) {
      const next = g.objectives[g.objIdx + 1];
      tgt = next && next.kind === 'reach' ? world.anchors[next.at] : world.anchors[g.mission.start];
    }
    inp.aimX = p.x + Math.cos(p.angle) * 100;
    inp.aimY = p.y + Math.sin(p.angle) * 100;

    if (p.vehicle) {
      const v = p.vehicle;
      const goal = tgt ?? world.anchors.beach;
      const diff = Math.atan2(goal.y - v.y, goal.x - v.x) - v.angle;
      const d = Math.atan2(Math.sin(diff), Math.cos(diff));
      inp.mx = Math.max(-1, Math.min(1, d * 2));
      inp.my = -1;
      if ((dist(v.x, v.y, goal.x, goal.y) < 220 || Math.abs(v.speed) < 5) && g.time > 2 && toggle) inp.interact = true;
      g.update(dt, inp);
      checkFinite(g);
      continue;
    }

    // luptă: inamicii care ne văd
    let foe: { x: number; y: number } | null = null;
    let fd = 480;
    for (const e of g.enemies) {
      if (e.dead || e.state !== 'combat') continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < fd && g.grid.losOpacity(p.x, p.y, e.x, e.y) < 0.6) {
        fd = d;
        foe = e;
      }
    }
    let shootAt: Vec | null = foe;
    let moveGoal: Vec | null = tgt;
    let stand = false;
    if (o && tgt) {
      const d = dist(p.x, p.y, tgt.x, tgt.y);
      const los = g.grid.losOpacity(p.x, p.y, tgt.x, tgt.y) < 0.5;
      if (o.kind === 'destroy' && (o.tag === 'convoy' || o.tag === 'generator')) {
        if (d < 650 && los) {
          shootAt = tgt;
          stand = d < 420;
        }
      } else if (o.kind === 'kill') {
        if (d < 420 && los) {
          shootAt = tgt;
          stand = d < 160;
        }
      } else if ((o.kind === 'free' || o.kind === 'plant') && g.prompt && /cușcă|prizonier|încărcătura/.test(g.prompt)) {
        inp.interact = toggle;
        stand = true;
      }
      if (o.kind === 'reach' && o.allies) {
        const lag = g.allies.some((a) => a.state === 'follow' && !a.riding && dist(a.x, a.y, p.x, p.y) > 220);
        if (lag) stand = true;
      }
    }
    if (shootAt) {
      inp.aimX = shootAt.x;
      inp.aimY = shootAt.y;
      inp.fire = true;
      inp.firePressed = toggle;
    }
    if (moveGoal && !stand) {
      repathT -= dt;
      if (!path || !pathGoal || dist(pathGoal.x, pathGoal.y, moveGoal.x, moveGoal.y) > 80 || repathT <= 0) {
        path = g.grid.findPath(p.x, p.y, moveGoal.x, moveGoal.y, passWalk, 60000);
        pathIdx = 0;
        pathGoal = { ...moveGoal };
        repathT = 4;
      }
      if (path && path.length) {
        let wp = path[Math.min(pathIdx, path.length - 1)];
        while (dist(p.x, p.y, wp.x, wp.y) < 16 && pathIdx < path.length - 1) {
          pathIdx++;
          wp = path[pathIdx];
        }
        const a = Math.atan2(wp.y - p.y, wp.x - p.x);
        inp.mx = Math.cos(a);
        inp.my = Math.sin(a);
        inp.sprint = !(o && o.kind === 'reach' && o.allies);
        if (!shootAt) {
          inp.aimX = p.x + inp.mx * 100;
          inp.aimY = p.y + inp.my * 100;
        }
      }
      if (dist(p.x, p.y, lastPos.x, lastPos.y) < 1) {
        stuckT += dt;
        if (stuckT > 1) {
          stuckT = 0;
          path = null;
          wiggle = 0.5;
        }
      } else stuckT = 0;
    }
    if (wiggle > 0) {
      wiggle -= dt;
      const a = Math.atan2(inp.my, inp.mx) + Math.PI / 2;
      inp.mx = Math.cos(a);
      inp.my = Math.sin(a);
    }
    lastPos = { x: p.x, y: p.y };
    if (DEBUG && Math.floor(g.time * 30) % 60 === 0) console.log(`t=${g.time.toFixed(0)} obj=${g.objIdx} p=${(p.x / 32).toFixed(1)},${(p.y / 32).toFixed(1)} tgt=${tgt ? (tgt.x / 32).toFixed(0) + ',' + (tgt.y / 32).toFixed(0) : '-'} path=${path ? path.length : 'null'} stand=${stand} foe=${!!foe} prompt=${g.prompt}`);
    g.update(dt, inp);
    g.drainEvents();
    checkFinite(g);
  }
  return g;
}

describe('misiunile', () => {
  for (let i = 0; i < MISSIONS.length; i++) {
    if (ENV.ONLY && ENV.ONLY !== String(i)) continue;
    it(`misiunea ${i + 1} (${MISSIONS[i].name}) se poate termina`, () => {
      const t0 = performance.now();
      const g = playMission(i);
      const ms = performance.now() - t0;
      console.log(`${MISSIONS[i].name}: ${g.state} obiectiv ${g.objIdx}/${g.objectives.length} timp ${g.time.toFixed(0)}s kills ${g.stats.kills} alarme ${g.stats.alarms} inamici ${g.enemies.length} (${ms.toFixed(0)} ms) ${g.failReason}`);
      expect(g.state).toBe('won');
    }, 120000);
  }
});

describe('fizică', () => {
  it('vehiculele parcate stau pe dale pe care pot merge și nu sar când urci în ele', () => {
    for (let mi = 0; mi < MISSIONS.length; mi++) {
      const g = new Game(world, mi, 2);
      g.godMode = true;
      g.enemies = [];
      for (const v of g.vehicles) {
        if (v.route) continue;
        const pass = v.kind === 'boat' ? passBoat : passDrive;
        expect(g.grid.clearLine(v.x, v.y, v.x, v.y, pass, VEH[v.kind].r), `${MISSIONS[mi].name}: ${v.kind} parcat greșit`).toBe(true);
      }
      const atv = g.vehicles.find((v) => v.kind === 'atv' && !v.route);
      if (!atv) continue;
      if (g.player.vehicle) {
        g.player.vehicle.driver = null;
        g.player.vehicle = null;
      }
      g.player.x = atv.x;
      g.player.y = atv.y;
      g.enterVehicle(atv);
      let maxJump = 0;
      for (let i = 0; i < 240; i++) {
        const inp = emptyInput();
        inp.my = -1;
        inp.mx = Math.sin(i / 20);
        inp.aimX = atv.x + 100;
        inp.aimY = atv.y;
        const ox = atv.x, oy = atv.y;
        g.update(1 / 60, inp);
        maxJump = Math.max(maxJump, Math.hypot(atv.x - ox, atv.y - oy));
      }
      expect(maxJump, MISSIONS[mi].name).toBeLessThan(12);
    }
  });

  it('jeepul condus haotic nu iese din hartă și nu dă NaN', () => {
    const g = new Game(world, 5, 1);
    g.godMode = true;
    const v = g.vehicles.find((x) => x.kind === 'jeep' && !x.driver)!;
    g.player.x = v.x;
    g.player.y = v.y;
    g.enterVehicle(v);
    for (let i = 0; i < 60 * 40; i++) {
      const inp = emptyInput();
      inp.my = Math.sin(i / 90) > -0.3 ? -1 : 1;
      inp.mx = Math.sin(i / 37);
      inp.brake = i % 200 < 20;
      inp.aimX = v.x + 100;
      inp.aimY = v.y;
      inp.fire = i % 50 < 10;
      g.update(1 / 60, inp);
      g.drainEvents();
      checkFinite(g);
    }
    expect(g.player.vehicle === v || v.dead).toBe(true);
  });
});
