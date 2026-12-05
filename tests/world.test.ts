import { describe, expect, it } from 'vitest';
import { passWalk } from '../src/core/grid';
import { generateWorld, roadRoute } from '../src/world/gen';
import { MAP, TP } from '../src/world/tiles';
import { MISSIONS } from '../src/game/missions';

const world = generateWorld();

describe('lumea', () => {
  it('generarea e deterministă', () => {
    const w2 = generateWorld();
    let diff = 0;
    for (let i = 0; i < MAP * MAP; i++) if (w2.tiles[i] !== world.tiles[i]) diff++;
    expect(diff).toBe(0);
    expect(w2.trees.length).toBe(world.trees.length);
  });

  it('are destul uscat, junglă și apă', () => {
    const count = new Array(TP.length).fill(0);
    for (let i = 0; i < MAP * MAP; i++) count[world.tiles[i]]++;
    const land = count.reduce((s, c, t) => s + (TP[t].walk ? c : 0), 0);
    console.log('dale:', TP.map((p, i) => `${p.name}=${count[i]}`).join(', '), 'copaci', world.trees.length);
    expect(land).toBeGreaterThan(18000);
    expect(count[6]).toBeGreaterThan(3000);
    expect(world.trees.length).toBeGreaterThan(1500);
  });

  it('punctele importante sunt accesibile pe jos de pe plajă', () => {
    const from = world.anchors.beach;
    const skip = new Set(['sea_start', 'village_boat', 'cove_heli', 'helipad']);
    for (const [name, a] of Object.entries(world.anchors)) {
      if (skip.has(name)) continue;
      const path = world.grid.findPath(from.x, from.y, a.x, a.y, passWalk, 60000);
      expect(path, 'drum spre ' + name).not.toBeNull();
    }
  });

  it('pazele și patrulele stau pe dale walkable', () => {
    const bad: string[] = [];
    for (const poi of Object.values(world.pois)) {
      for (const g of poi.guards) if (!TP[world.grid.tileAt(g.x, g.y)].walk) bad.push(`${poi.id} paznic ${g.x / 32},${g.y / 32}`);
      for (const l of poi.patrols) for (const p of l) if (!TP[world.grid.tileAt(p.x, p.y)].walk) bad.push(`${poi.id} patrulă ${p.x / 32},${p.y / 32}`);
    }
    expect(bad).toEqual([]);
    for (const m of MISSIONS) expect(TP[world.grid.tileAt(world.anchors[m.start].x, world.anchors[m.start].y)].walk || m.startBoat, m.name).toBe(true);
  });

  it('drumurile leagă toate nodurile', () => {
    for (const n of world.nodes) {
      const r = roadRoute(world, 'crossC', n.id);
      expect(r, 'drum spre ' + n.id).not.toBeNull();
    }
  });
});
