import { dist } from '../core/math';
import type { Game } from '../game/game';
import { currentWeapon } from '../game/player';
import type { Enemy } from '../game/types';
import { VEH } from '../game/vehicles';
import { WEAPONS } from '../game/weapons';
import type { WTree } from '../world/gen';
import { MAP, T, TILE } from '../world/tiles';
import { Fx } from './fx';
import { drawBody, drawDog, drawHuman, drawPickup, drawProp, drawVehicle, lookFor, LOOKS } from './sprites';
import { CPX, FOLIAGE_PAD, Terrain } from './terrain';

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Drop {
  x: number;
  y: number;
  len: number;
  spd: number;
}

export class Renderer {
  ctx: CanvasRenderingContext2D;
  dpr = 1;
  w = 800;
  h = 600;
  terrain: Terrain;
  fx = new Fx();
  cam = { x: 0, y: 0, zoom: 1 };
  private shakeX = 0;
  private shakeY = 0;
  private light: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private drops: Drop[] = [];
  private roofAlpha = new Map<number, number>();
  showCones = true;
  view: View = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private camInit = false;

  constructor(public canvas: HTMLCanvasElement, public game: Game) {
    this.ctx = canvas.getContext('2d')!;
    this.terrain = new Terrain(game.world);
    this.light = document.createElement('canvas');
    this.lctx = this.light.getContext('2d')!;
    for (let i = 0; i < 260; i++) this.drops.push({ x: Math.random(), y: Math.random(), len: 10 + Math.random() * 16, spd: 0.9 + Math.random() * 0.6 });
    this.resize();
  }

  setGame(g: Game) {
    this.game = g;
    this.fx = new Fx();
    this.roofAlpha.clear();
    this.camInit = false;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = this.canvas.clientWidth || window.innerWidth;
    this.h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.light.width = Math.ceil(this.w / 2);
    this.light.height = Math.ceil(this.h / 2);
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const z = this.cam.zoom;
    return { x: this.cam.x + (sx - this.w / 2) / z, y: this.cam.y + (sy - this.h / 2) / z };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    const z = this.cam.zoom;
    return { x: (wx - this.cam.x) * z + this.w / 2, y: (wy - this.cam.y) * z + this.h / 2 };
  }

  baseZoom(): number {
    return Math.max(0.6, Math.min(2.2, Math.min(this.h / 640, this.w / 980)));
  }

  /** Camera: urmărește eroul și privește spre țintă. */
  updateCamera(dt: number, mouse: { x: number; y: number }, far: boolean, demo?: { x: number; y: number }) {
    const g = this.game;
    const p = g.player;
    const v = p.vehicle;
    let tx: number, ty: number;
    let zoom = this.baseZoom();
    if (demo) {
      tx = demo.x;
      ty = demo.y;
    } else if (v) {
      tx = v.x + v.vx * 0.45;
      ty = v.y + v.vy * 0.45;
      zoom *= 1 - Math.min(0.32, Math.abs(v.speed) / 1100);
    } else {
      const look = WEAPONS[currentWeapon(p)].look * (far ? 2.2 : 1);
      const mx = (mouse.x - this.w / 2) / this.cam.zoom, my = (mouse.y - this.h / 2) / this.cam.zoom;
      const lim = far ? 700 : 320;
      tx = p.x + Math.max(-lim, Math.min(lim, mx * look));
      ty = p.y + Math.max(-lim, Math.min(lim, my * look));
      if (far) zoom *= 0.82;
    }
    if (!this.camInit) {
      this.cam.x = tx;
      this.cam.y = ty;
      this.cam.zoom = zoom;
      this.camInit = true;
    }
    const k = Math.min(1, dt * (v ? 4 : 6));
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.cam.zoom += (zoom - this.cam.zoom) * Math.min(1, dt * 2);
    const s = g.shake * 12;
    this.shakeX = (Math.random() - 0.5) * s;
    this.shakeY = (Math.random() - 0.5) * s;
    const z = this.cam.zoom;
    this.view = { x0: this.cam.x - this.w / 2 / z, y0: this.cam.y - this.h / 2 / z, x1: this.cam.x + this.w / 2 / z, y1: this.cam.y + this.h / 2 / z };
  }

  private inView(x: number, y: number, m = 80): boolean {
    const v = this.view;
    return x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m;
  }

  draw(t: number, hidePlayer = false) {
    const g = this.game;
    const x = this.ctx;
    const z = this.cam.zoom;
    const V = this.view;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    x.fillStyle = '#123f4f';
    x.fillRect(0, 0, this.w, this.h);
    x.save();
    x.translate(this.w / 2, this.h / 2);
    x.scale(z, z);
    x.translate(-this.cam.x + this.shakeX, -this.cam.y + this.shakeY);
    x.imageSmoothingEnabled = true;

    // teren
    const c0 = Math.floor(V.x0 / CPX), c1 = Math.floor(V.x1 / CPX);
    const r0 = Math.floor(V.y0 / CPX), r1 = Math.floor(V.y1 / CPX);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      const c = this.terrain.getGround(cx, cy);
      if (c) x.drawImage(c, cx * CPX, cy * CPX);
    }
    this.drawWater(x, t);
    this.fx.drawDecals(x, V);

    const night = g.tod === 'night';
    for (const p of g.props) if (p.kind !== 'heli' && this.inView(p.x, p.y, 160)) drawProp(x, p, t, g.alarm, night || g.tod === 'dusk');
    for (const p of g.pickups) if (this.inView(p.x, p.y)) drawPickup(x, p, t);
    // cadavre
    for (const e of g.enemies) {
      if (!e.dead || !this.inView(e.x, e.y)) continue;
      drawBody(x, e.x, e.y, e.angle, e.kind === 'dog' ? null : lookFor(e), e.kind === 'dog');
    }
    for (const a of g.allies) if (a.state === 'dead' && this.inView(a.x, a.y)) drawBody(x, a.x, a.y, a.angle, LOOKS.ally, false);
    // grenade și proiectile
    for (const b of g.projectiles) {
      if (!this.inView(b.x, b.y)) continue;
      if (b.kind === 'grenade') {
        x.fillStyle = 'rgba(0,0,0,0.3)';
        x.beginPath();
        x.arc(b.x + 2, b.y + 3, 4, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#3f4d2c';
        x.beginPath();
        x.arc(b.x, b.y - b.z * 0.25, 4.5, 0, Math.PI * 2);
        x.fill();
        if (b.fuse < 0.8 && Math.sin(t * 30) > 0) {
          x.fillStyle = '#ff4030';
          x.beginPath();
          x.arc(b.x, b.y - b.z * 0.25, 1.8, 0, Math.PI * 2);
          x.fill();
        }
      } else if (b.kind === 'rocket') {
        const a = Math.atan2(b.vy, b.vx);
        x.save();
        x.translate(b.x, b.y);
        x.rotate(a);
        x.fillStyle = '#4b5a32';
        x.fillRect(-10, -3, 16, 6);
        x.fillStyle = '#222';
        x.fillRect(6, -2, 4, 4);
        x.restore();
        this.fx.add('smoke', b.x - Math.cos(a) * 12, b.y - Math.sin(a) * 12, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.9, 5, '', 12);
        this.fx.add('fire', b.x - Math.cos(a) * 12, b.y - Math.sin(a) * 12, -b.vx * 0.05, -b.vy * 0.05, 0.12, 7);
      } else if (b.kind === 'arrow') {
        const a = Math.atan2(b.vy, b.vx);
        x.strokeStyle = '#b89a6a';
        x.lineWidth = 1.6;
        x.beginPath();
        x.moveTo(b.x - Math.cos(a) * 16, b.y - Math.sin(a) * 16);
        x.lineTo(b.x, b.y);
        x.stroke();
      } else {
        const gr = x.createLinearGradient(b.px, b.py, b.x, b.y);
        gr.addColorStop(0, 'rgba(255,220,140,0)');
        gr.addColorStop(1, b.team === 'player' ? 'rgba(255,240,190,0.9)' : 'rgba(255,190,120,0.9)');
        x.strokeStyle = gr;
        x.lineWidth = b.weapon === 'sniper' ? 2.2 : 1.5;
        x.beginPath();
        x.moveTo(b.px, b.py);
        x.lineTo(b.x, b.y);
        x.stroke();
      }
    }
    // vehicule
    for (const v of g.vehicles) if (this.inView(v.x, v.y, 120)) drawVehicle(x, v, t, night || g.tod === 'dusk');
    // oameni
    for (const a of g.allies) {
      if (a.state === 'dead' || a.riding || !this.inView(a.x, a.y)) continue;
      drawHuman(x, a.x, a.y, a.angle, LOOKS.ally, null, a.walk, a.moving, { tied: a.state === 'captive' });
    }
    for (const e of g.enemies) {
      if (e.dead || !this.inView(e.x, e.y)) continue;
      if (e.vehicle) {
        if (e.seat === 'gunner' && e.vehicle.kind !== 'truck') {
          const v = e.vehicle;
          drawHuman(x, v.x - Math.cos(v.angle) * 10, v.y - Math.sin(v.angle) * 10, v.turretAngle, lookFor(e), null, 0, 0);
        } else if (e.seat === 'driver' && (e.vehicle.kind === 'atv' || e.vehicle.kind === 'boat')) {
          drawHuman(x, e.vehicle.x, e.vehicle.y, e.vehicle.angle, lookFor(e), null, 0, 0);
        }
        continue;
      }
      if (e.kind === 'dog') drawDog(x, e.x, e.y, e.angle, e.walk, e.moving, e.hitT > 0);
      else drawHuman(x, e.x, e.y, e.angle, lookFor(e), e.weapon, e.walk, e.moving, { hit: e.hitT > 0, recoil: e.muzzleT > 0 ? 1 : 0 });
      if (e.muzzleT > 0) this.muzzle(x, e.x, e.y, e.angle, WEAPONS[e.weapon].len);
    }
    const p = g.player;
    if (!hidePlayer && !p.dead && (!p.vehicle || p.vehicle.kind === 'atv' || p.vehicle.kind === 'boat' || p.vehicle.kind === 'jeep')) this.drawPlayer(x, t);
    if (p.dead) drawBody(x, p.x, p.y, p.angle + Math.PI, LOOKS.player, false);

    // vegetația deasă (acoperă)
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      const c = this.terrain.getFoliage(cx, cy);
      if (c) x.drawImage(c, cx * CPX - FOLIAGE_PAD, cy * CPX - FOLIAGE_PAD);
    }
    // eroul ascuns se vede vag prin frunze
    if (!hidePlayer && !p.dead && !p.vehicle) {
      const tl = g.grid.tileAt(p.x, p.y);
      if (tl === T.BUSH || tl === T.TALLGRASS || tl === T.JUNGLE || tl === T.FIELD) {
        x.globalAlpha = 0.45;
        this.drawPlayer(x, t);
        x.globalAlpha = 1;
        if (p.cover > 0.6) {
          x.strokeStyle = 'rgba(160,230,140,0.5)';
          x.lineWidth = 1.5;
          x.setLineDash([4, 4]);
          x.beginPath();
          x.arc(p.x, p.y, 17, 0, Math.PI * 2);
          x.stroke();
          x.setLineDash([]);
        }
      }
    }
    // acoperișuri
    for (const b of g.world.buildings) {
      const bx = b.x * TILE - 4, by = b.y * TILE - 4;
      if (!this.inView(bx + b.w * 16, by + b.h * 16, b.w * 16 + b.h * 16 + 60)) continue;
      const inside = p.building === b.id;
      const cur = this.roofAlpha.get(b.id) ?? 1;
      const nv = cur + ((inside ? 0 : 1) - cur) * 0.15;
      this.roofAlpha.set(b.id, nv);
      if (nv < 0.02) continue;
      x.globalAlpha = nv;
      x.drawImage(this.terrain.roofs[b.id], bx, by);
      x.globalAlpha = 1;
    }
    // elicopterele și coroanele copacilor
    for (const q of g.props) if (q.kind === 'heli' && this.inView(q.x, q.y, 160)) drawProp(x, q, t, false, night);
    this.drawTrees(x, t);
    this.fx.drawParticles(x);
    x.restore();

    this.drawLighting(t);
    if (g.rain) this.drawRain(t);
    // indicatoare peste întuneric
    x.save();
    x.translate(this.w / 2, this.h / 2);
    x.scale(z, z);
    x.translate(-this.cam.x + this.shakeX, -this.cam.y + this.shakeY);
    if (!hidePlayer) this.drawIndicators(x, t);
    x.restore();
    this.vignette();
  }

  private muzzle(x: CanvasRenderingContext2D, px: number, py: number, a: number, len: number) {
    const mx = px + Math.cos(a) * (len + 10), my = py + Math.sin(a) * (len + 10);
    x.save();
    x.translate(mx, my);
    x.rotate(a);
    x.fillStyle = 'rgba(255,230,150,0.95)';
    x.beginPath();
    x.moveTo(0, -4);
    x.lineTo(14, 0);
    x.lineTo(0, 4);
    x.closePath();
    x.fill();
    x.restore();
  }

  private drawPlayer(x: CanvasRenderingContext2D, _t: number) {
    const g = this.game;
    const p = g.player;
    if (p.vehicle) {
      const v = p.vehicle;
      if (v.kind === 'jeep') {
        drawHuman(x, v.x + Math.cos(v.angle) * 2 - Math.sin(v.angle) * -6, v.y + Math.sin(v.angle) * 2 + Math.cos(v.angle) * -6, v.angle, LOOKS.player, null, 0, 0);
      } else drawHuman(x, v.x, v.y, v.angle, LOOKS.player, null, 0, 0);
      return;
    }
    const w = currentWeapon(p);
    const firing = w !== 'knife' && p.cooldown > 1 / WEAPONS[w].rate - 0.06;
    drawHuman(x, p.x, p.y, p.angle, LOOKS.player, w, p.walk, p.moving, {
      crouch: p.crouch,
      recoil: p.recoil * 6,
      hit: p.hurtT > 0.3,
      melee: p.meleeT > 0 ? Math.sin((1 - p.meleeT / 0.42) * Math.PI) : 0,
    });
    if (firing && WEAPONS[w].proj === 'bullet' && p.cooldown > 0 && WEAPONS[w].noise > 200) this.muzzle(x, p.x, p.y, p.angle, WEAPONS[w].len);
  }

  private drawWater(x: CanvasRenderingContext2D, t: number) {
    const V = this.view;
    const tx0 = Math.max(0, Math.floor(V.x0 / TILE)), tx1 = Math.min(MAP - 1, Math.floor(V.x1 / TILE));
    const ty0 = Math.max(0, Math.floor(V.y0 / TILE)), ty1 = Math.min(MAP - 1, Math.floor(V.y1 / TILE));
    const tiles = this.game.world.tiles;
    x.strokeStyle = 'rgba(210,240,245,0.16)';
    x.lineWidth = 1.2;
    x.beginPath();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const tl = tiles[ty * MAP + tx];
      if (tl !== T.DEEP && tl !== T.SHALLOW) continue;
      const ph = (tx * 0.37 + ty * 0.71) % 1;
      const s = Math.sin(t * 1.3 + ph * 6.28);
      if (s < 0.2) continue;
      const wx = tx * TILE + ((ph * 17 + t * 6) % 26), wy = ty * TILE + ((ph * 29) % 26) + 3;
      x.moveTo(wx, wy);
      x.quadraticCurveTo(wx + 5, wy - 2.5 * s, wx + 10, wy);
    }
    x.stroke();
    // margini de spumă (puncte în apa mică)
    if (this.game.tod !== 'night') {
      x.fillStyle = 'rgba(240,250,250,0.12)';
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if (tiles[ty * MAP + tx] !== T.SHALLOW) continue;
        const s = Math.sin(t * 2 + tx * 1.3 + ty * 0.7);
        if (s > 0.6) x.fillRect(tx * TILE + ((tx * 7) % 24), ty * TILE + ((ty * 11) % 24), 3, 2);
      }
    }
  }

  private drawTrees(x: CanvasRenderingContext2D, t: number) {
    const g = this.game;
    const V = this.view;
    const tx0 = Math.max(0, Math.floor(V.x0 / TILE) - 3), tx1 = Math.min(MAP - 1, Math.floor(V.x1 / TILE) + 3);
    const ty0 = Math.max(0, Math.floor(V.y0 / TILE) - 3), ty1 = Math.min(MAP - 1, Math.floor(V.y1 / TILE) + 3);
    const p = g.player;
    const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
    const trees = g.world.trees;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = g.world.treeAt[ty * MAP + tx];
      if (!i) continue;
      const tr: WTree = trees[i - 1];
      const spr = tr.kind === 'palm' ? this.terrain.palmSprites[tr.variant % 4] : this.terrain.treeSprites[tr.variant % 6];
      const d = Math.hypot(px - tr.x, py - tr.y);
      const alpha = d < tr.r * 0.95 ? 0.32 : d < tr.r * 1.25 ? 0.32 + ((d - tr.r * 0.95) / (tr.r * 0.3)) * 0.68 : 1;
      const sway = Math.sin(t * 0.9 + tr.x * 0.01 + tr.y * 0.013) * 0.025;
      const s = tr.r / 64;
      x.save();
      x.globalAlpha = alpha;
      x.translate(tr.x, tr.y);
      x.rotate(tr.rot + sway);
      x.scale(s, s);
      x.drawImage(spr, -spr.width / 2, -spr.height / 2);
      x.restore();
    }
    x.globalAlpha = 1;
  }

  private hole(lx: CanvasRenderingContext2D, wx: number, wy: number, r: number, a: number) {
    const z = this.cam.zoom / 2;
    const sx = (wx - this.cam.x) * z + this.w / 4, sy = (wy - this.cam.y) * z + this.h / 4;
    const rr = r * z;
    if (sx < -rr || sy < -rr || sx > this.w / 2 + rr || sy > this.h / 2 + rr) return;
    const g = lx.createRadialGradient(sx, sy, 0, sx, sy, rr);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(0.55, `rgba(0,0,0,${a * 0.6})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = g;
    lx.beginPath();
    lx.arc(sx, sy, rr, 0, Math.PI * 2);
    lx.fill();
  }

  private cone(lx: CanvasRenderingContext2D, wx: number, wy: number, ang: number, len: number, half: number, a: number) {
    const z = this.cam.zoom / 2;
    const sx = (wx - this.cam.x) * z + this.w / 4, sy = (wy - this.cam.y) * z + this.h / 4;
    const L = len * z;
    const g = lx.createRadialGradient(sx, sy, 0, sx, sy, L);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = g;
    lx.beginPath();
    lx.moveTo(sx, sy);
    lx.arc(sx, sy, L, ang - half, ang + half);
    lx.closePath();
    lx.fill();
  }

  private drawLighting(t: number) {
    const g = this.game;
    const x = this.ctx;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (g.tod === 'day') return;
    const lx = this.lctx;
    const dark = g.tod === 'night' ? 'rgba(6,10,28,0.86)' : g.tod === 'dusk' ? 'rgba(48,26,62,0.3)' : 'rgba(40,52,90,0.26)';
    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, this.light.width, this.light.height);
    lx.fillStyle = dark;
    lx.fillRect(0, 0, this.light.width, this.light.height);
    lx.globalCompositeOperation = 'destination-out';
    const p = g.player;
    const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
    this.hole(lx, px, py, g.tod === 'night' ? 210 : 260, 0.6);
    for (const q of g.props) {
      if (!this.inView(q.x, q.y, 300)) continue;
      if (q.kind === 'lamp' && q.alive && q.powered) this.hole(lx, q.x, q.y, 210, 0.95);
      else if (q.kind === 'campfire') this.hole(lx, q.x, q.y, 170 + Math.sin(t * 11) * 10, 0.9);
      else if (q.kind === 'fueltank' && !q.alive && g.time - q.hitT < 40) this.hole(lx, q.x, q.y, 330, 1);
      else if (q.kind === 'siren' && g.alarm && q.powered && q.alive && Math.sin(t * 14) > 0) this.hole(lx, q.x, q.y, 90, 0.7);
    }
    for (const v of g.vehicles) {
      if (!this.inView(v.x, v.y, 400)) continue;
      if (v.dead && v.burnT > -25) this.hole(lx, v.x, v.y, 220, 0.9);
      else if (!v.dead && v.driver && g.tod === 'night') this.cone(lx, v.x + Math.cos(v.angle) * 20, v.y + Math.sin(v.angle) * 20, v.angle, 420, 0.42, 0.85);
    }
    if (g.tod === 'night') {
      for (const e of g.enemies) {
        if (e.dead || e.kind === 'dog' || e.vehicle || !this.inView(e.x, e.y, 400)) continue;
        this.cone(lx, e.x, e.y, e.angle, 400, 0.38, 0.75);
      }
    }
    for (const f of this.fx.flashes) this.hole(lx, f.x, f.y, f.r, Math.min(1, (f.life / f.max) * 1.2));
    for (const pt of this.fx.parts) if (pt.kind === 'fire' && Math.random() < 0.3) this.hole(lx, pt.x, pt.y, pt.size * 5, 0.25);
    x.imageSmoothingEnabled = true;
    x.drawImage(this.light, 0, 0, this.w, this.h);
    if (g.tod === 'dusk') {
      x.globalCompositeOperation = 'soft-light';
      x.fillStyle = 'rgba(255,150,70,0.22)';
      x.fillRect(0, 0, this.w, this.h);
      x.globalCompositeOperation = 'source-over';
    } else if (g.tod === 'dawn') {
      const gr = x.createLinearGradient(0, 0, 0, this.h);
      gr.addColorStop(0, 'rgba(230,220,255,0.12)');
      gr.addColorStop(1, 'rgba(255,200,170,0.08)');
      x.fillStyle = gr;
      x.fillRect(0, 0, this.w, this.h);
    }
  }

  private drawRain(t: number) {
    const x = this.ctx;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    x.fillStyle = 'rgba(30,40,60,0.12)';
    x.fillRect(0, 0, this.w, this.h);
    x.strokeStyle = 'rgba(190,210,230,0.32)';
    x.lineWidth = 1;
    x.beginPath();
    for (const d of this.drops) {
      const yy = ((d.y + t * d.spd * 1.4) % 1) * (this.h + 60) - 30;
      const xx = ((d.x + t * 0.05) % 1) * (this.w + 60) - 30 - yy * 0.18;
      x.moveTo(xx, yy);
      x.lineTo(xx - d.len * 0.25, yy + d.len);
    }
    x.stroke();
    if (Math.random() < 0.9) {
      const V = this.view;
      for (let i = 0; i < 3; i++) this.fx.add('splash', V.x0 + Math.random() * (V.x1 - V.x0), V.y0 + Math.random() * (V.y1 - V.y0), 0, 0, 0.25, 1.5);
    }
  }

  private vignette() {
    const x = this.ctx;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const g = x.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.45, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    x.fillStyle = g;
    x.fillRect(0, 0, this.w, this.h);
    const hurt = this.game.player.hurtT;
    const low = this.game.player.hp < 30 && !this.game.player.dead ? 0.25 + Math.sin(performance.now() / 180) * 0.1 : 0;
    const a = Math.max(hurt > 0 ? hurt * 0.9 : 0, low);
    if (a > 0) {
      const r = x.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.3, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.7);
      r.addColorStop(0, 'rgba(120,0,0,0)');
      r.addColorStop(1, `rgba(150,0,0,${Math.min(0.6, a)})`);
      x.fillStyle = r;
      x.fillRect(0, 0, this.w, this.h);
    }
  }

  private drawIndicators(x: CanvasRenderingContext2D, t: number) {
    const g = this.game;
    const p = g.player;
    const z = this.cam.zoom;
    const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
    // conuri de vedere
    if (this.showCones) {
      for (const e of g.enemies) {
        if (e.dead || e.vehicle || e.kind === 'dog' || !this.inView(e.x, e.y, 200)) continue;
        if (dist(e.x, e.y, px, py) > 900 || e.state === 'combat' || e.state === 'alarm' || e.state === 'flee') continue;
        const range = (e.kind === 'sniper' ? 620 : 340) * (g.tod === 'night' ? 0.7 : g.tod === 'day' ? 1 : 0.85);
        const col = e.state === 'search' || e.state === 'suspicious' ? '255,200,60' : '255,255,255';
        const gr = x.createRadialGradient(e.x, e.y, 10, e.x, e.y, range);
        gr.addColorStop(0, `rgba(${col},${col.startsWith('255,255') ? 0.08 : 0.11})`);
        gr.addColorStop(1, `rgba(${col},0)`);
        x.fillStyle = gr;
        x.beginPath();
        x.moveTo(e.x, e.y);
        x.arc(e.x, e.y, range, e.angle - 0.95, e.angle + 0.95);
        x.closePath();
        x.fill();
      }
    }
    // laserul lunetiștilor
    for (const e of g.enemies) {
      if (e.dead || e.kind !== 'sniper' || e.state !== 'combat' || !e.canSee || !e.target) continue;
      x.strokeStyle = `rgba(255,30,30,${0.35 + Math.sin(t * 20) * 0.15})`;
      x.lineWidth = 1.2 / z;
      x.beginPath();
      x.moveTo(e.x, e.y);
      x.lineTo(e.target.x, e.target.y);
      x.stroke();
    }
    // nivelul de atenție deasupra inamicilor
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (const e of g.enemies) {
      if (e.dead || !this.inView(e.x, e.y)) continue;
      this.awareMark(x, e, t);
    }
    // aliați
    for (const a of g.allies) {
      if (a.state !== 'follow' || a.riding) continue;
      x.fillStyle = '#7dff8a';
      x.beginPath();
      x.moveTo(a.x - 5, a.y - 26);
      x.lineTo(a.x + 5, a.y - 26);
      x.lineTo(a.x, a.y - 20);
      x.fill();
      const w = 22;
      x.fillStyle = 'rgba(0,0,0,0.5)';
      x.fillRect(a.x - w / 2, a.y - 32, w, 3);
      x.fillStyle = '#7dff8a';
      x.fillRect(a.x - w / 2, a.y - 32, (w * a.hp) / a.maxHp, 3);
    }
    // ținte de obiectiv
    const pulse = 0.5 + Math.sin(t * 4) * 0.5;
    for (const o of g.objectiveTargets()) {
      if (!this.inView(o.x, o.y, 40)) continue;
      x.save();
      x.translate(o.x, o.y - 34 - pulse * 6);
      x.fillStyle = `rgba(255,210,60,${0.7 + pulse * 0.3})`;
      x.strokeStyle = 'rgba(40,30,0,0.8)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(0, 10);
      x.lineTo(-8, -2);
      x.lineTo(8, -2);
      x.closePath();
      x.fill();
      x.stroke();
      x.restore();
      x.strokeStyle = `rgba(255,210,60,${0.25 + pulse * 0.25})`;
      x.lineWidth = 2;
      x.beginPath();
      x.arc(o.x, o.y, 26 + pulse * 6, 0, Math.PI * 2);
      x.stroke();
    }
    // încărcăturile armate
    for (const c of g.charges) {
      if (!c.armed || c.t <= 0) continue;
      x.fillStyle = '#ff5040';
      x.font = 'bold 16px "Barlow Condensed", sans-serif';
      x.fillText(Math.ceil(c.t).toString(), c.x, c.y - 52);
    }
    void VEH;
  }

  private awareMark(x: CanvasRenderingContext2D, e: Enemy, t: number) {
    const y = e.y - 26;
    if (e.state === 'combat' || e.state === 'alarm') {
      x.fillStyle = '#ff3b2a';
      x.font = 'bold 20px "Barlow Condensed", sans-serif';
      x.fillText(e.state === 'alarm' ? '!!' : '!', e.x, y);
      return;
    }
    if (e.state === 'search') {
      x.fillStyle = '#ffc63a';
      x.font = 'bold 18px "Barlow Condensed", sans-serif';
      x.fillText('?', e.x, y);
      return;
    }
    if (e.aware < 0.04) return;
    const a = Math.min(1, e.aware);
    x.lineWidth = 3;
    x.strokeStyle = 'rgba(0,0,0,0.5)';
    x.beginPath();
    x.arc(e.x, y, 6, 0, Math.PI * 2);
    x.stroke();
    x.strokeStyle = a > 0.6 ? '#ff9a2a' : a > 0.35 ? '#ffd23a' : '#ffffff';
    x.beginPath();
    x.arc(e.x, y, 6, -Math.PI / 2, -Math.PI / 2 + a * Math.PI * 2);
    x.stroke();
    if (e.state === 'suspicious') {
      x.fillStyle = '#ffffff';
      x.font = 'bold 11px "Barlow Condensed", sans-serif';
      x.fillText('?', e.x, y + 0.5 + Math.sin(t * 8) * 0.5);
    }
  }
}
