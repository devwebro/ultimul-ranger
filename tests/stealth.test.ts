import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { emptyInput } from '../src/game/types';
import { generateWorld } from '../src/world/gen';
import { MAP, T, TILE } from '../src/world/tiles';

const world = generateWorld();
// un teren de probă: iarbă goală, fără copaci
const X0 = 60, Y0 = 60, S = 30;
for (let y = Y0; y < Y0 + S; y++) for (let x = X0; x < X0 + S; x++) {
  world.tiles[y * MAP + x] = T.GRASS;
  world.treeAt[y * MAP + x] = 0;
}
const px = (t: number) => t * TILE + TILE / 2;

function setup(mission = 0) {
  const g = new Game(world, mission, 5);
  g.enemies = [];
  g.vehicles = [];
  const p = g.player;
  if (p.vehicle) p.vehicle = null;
  const e = g.spawnEnemy('soldier', px(X0 + 5), px(Y0 + 15), 0, { weapon: 'rifle' });
  return { g, e };
}

function run(g: Game, sec: number, crouch = false) {
  const inp = emptyInput();
  inp.aimX = g.player.x + 50;
  inp.aimY = g.player.y;
  g.player.crouch = crouch;
  for (let i = 0; i < sec * 30; i++) {
    g.update(1 / 30, inp);
    g.drainEvents();
  }
}

describe('stealth', () => {
  it('ziua, în câmp deschis, inamicul te vede în față', () => {
    const { g, e } = setup();
    g.player.x = px(X0 + 13);
    g.player.y = px(Y0 + 15);
    run(g, 2);
    expect(e.state).toBe('combat');
  });

  it('ghemuit și nemișcat într-un tufiș nu ești văzut de la distanță', () => {
    const { g, e } = setup();
    for (let y = Y0 + 13; y <= Y0 + 17; y++) for (let x = X0 + 15; x <= X0 + 19; x++) world.tiles[y * MAP + x] = T.BUSH;
    g.player.x = px(X0 + 17);
    g.player.y = px(Y0 + 15);
    run(g, 4, true);
    expect(e.state).not.toBe('combat');
    for (let y = Y0 + 13; y <= Y0 + 17; y++) for (let x = X0 + 15; x <= X0 + 19; x++) world.tiles[y * MAP + x] = T.GRASS;
  });

  it('nu vede prin ziduri', () => {
    const { g, e } = setup();
    for (let y = Y0 + 10; y <= Y0 + 20; y++) world.tiles[y * MAP + X0 + 9] = T.WALL;
    g.player.x = px(X0 + 12);
    g.player.y = px(Y0 + 15);
    run(g, 3);
    expect(e.state).not.toBe('combat');
    for (let y = Y0 + 10; y <= Y0 + 20; y++) world.tiles[y * MAP + X0 + 9] = T.GRASS;
  });

  it('nu vede în spate, iar cuțitul din spate elimină în liniște', () => {
    const { g, e } = setup();
    e.angle = e.homeAngle = Math.PI;
    g.player.x = px(X0 + 6);
    g.player.y = px(Y0 + 15);
    g.player.crouch = true;
    run(g, 1, true);
    expect(e.state).not.toBe('combat');
    const inp = emptyInput();
    inp.aimX = e.x;
    inp.aimY = e.y;
    inp.knife = true;
    g.update(1 / 30, inp);
    expect(e.dead).toBe(true);
    expect(g.stats.stealthKills).toBe(1);
  });

  it('noaptea, în afara luminii, ești greu de văzut', () => {
    const { g, e } = setup(2);
    e.angle = e.homeAngle = 0.7;
    g.player.x = px(X0 + 16);
    g.player.y = px(Y0 + 15);
    run(g, 3, true);
    expect(e.state).not.toBe('combat');
  });

  it('un foc de armă fără amortizor atrage inamicii din apropiere', () => {
    const { g, e } = setup();
    e.angle = Math.PI;
    g.player.x = px(X0 + 14);
    g.player.y = px(Y0 + 22);
    g.noise(g.player.x, g.player.y, 700, 'shot', 'player');
    expect(e.state === 'search' || e.state === 'suspicious').toBe(true);
  });
});
