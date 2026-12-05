import type { Game } from '../game/game';
import type { GEvent } from '../game/types';
import { VEH } from '../game/vehicles';

type Kind = 'smoke' | 'fire' | 'spark' | 'dust' | 'blood' | 'shell' | 'splash' | 'debris' | 'ember' | 'rain';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  kind: Kind;
  rot: number;
  vr: number;
  color: string;
}

interface Decal {
  x: number;
  y: number;
  kind: 'blood' | 'scorch' | 'hole' | 'skid' | 'pool' | 'shell';
  r: number;
  rot: number;
  t: number;
  x2?: number;
  y2?: number;
}

export interface Flash {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  parts: Particle[] = [];
  decals: Decal[] = [];
  flashes: Flash[] = [];
  private skidPrev = new Map<number, { x: number; y: number }[]>();

  add(kind: Kind, x: number, y: number, vx: number, vy: number, life: number, size: number, color = '', grow = 0) {
    if (this.parts.length > 1400) return;
    this.parts.push({ x, y, vx, vy, life, max: life, size, grow, kind, rot: rnd(0, 6), vr: rnd(-8, 8), color });
  }

  decal(d: Omit<Decal, 't'>) {
    this.decals.push({ ...d, t: 0 });
    if (this.decals.length > 700) this.decals.splice(0, this.decals.length - 700);
  }

  flash(x: number, y: number, r: number, life: number, color: string) {
    this.flashes.push({ x, y, r, life, max: life, color });
  }

  handle(e: GEvent) {
    switch (e.type) {
      case 'shot': {
        const big = e.weapon === 'sniper' || e.weapon === 'lmg' || e.weapon === 'shotgun' || e.weapon === 'mounted' || e.weapon === 'rpg';
        if (e.weapon !== 'bow' && e.weapon !== 'pistol_s') this.flash(e.x, e.y, big ? 190 : 140, 0.07, '255,200,120');
        else if (e.weapon === 'pistol_s') this.flash(e.x, e.y, 40, 0.05, '255,220,160');
        if (e.weapon === 'rpg') for (let i = 0; i < 10; i++) this.add('smoke', e.x - Math.cos(e.angle) * 40, e.y - Math.sin(e.angle) * 40, -Math.cos(e.angle) * rnd(40, 120) + rnd(-30, 30), -Math.sin(e.angle) * rnd(40, 120) + rnd(-30, 30), rnd(0.8, 1.6), rnd(8, 14), '', 18);
        else if (e.weapon !== 'bow') {
          this.add('smoke', e.x, e.y, Math.cos(e.angle) * 30 + rnd(-10, 10), Math.sin(e.angle) * 30 + rnd(-10, 10), 0.5, 4, '', 14);
          const sa = e.angle + Math.PI / 2;
          this.add('shell', e.x - Math.cos(e.angle) * 14, e.y - Math.sin(e.angle) * 14, Math.cos(sa) * rnd(60, 110), Math.sin(sa) * rnd(60, 110), 0.5, 2);
        }
        break;
      }
      case 'explosion': {
        const r = e.r;
        this.flash(e.x, e.y, r * 3.2, 0.45, '255,170,80');
        for (let i = 0; i < 26; i++) {
          const a = rnd(0, Math.PI * 2), s = rnd(40, r * 2.2);
          this.add('fire', e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.3, 0.7), rnd(10, 22), '', -10);
        }
        for (let i = 0; i < 22; i++) {
          const a = rnd(0, Math.PI * 2), s = rnd(20, r * 1.2);
          this.add('smoke', e.x + rnd(-10, 10), e.y + rnd(-10, 10), Math.cos(a) * s, Math.sin(a) * s, rnd(1.5, 3.5), rnd(14, 26), '', 22);
        }
        for (let i = 0; i < 18; i++) {
          const a = rnd(0, Math.PI * 2), s = rnd(150, 500);
          this.add('spark', e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.2, 0.6), 2);
          this.add('debris', e.x, e.y, Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5, rnd(0.4, 0.9), rnd(2, 4));
        }
        this.decal({ x: e.x, y: e.y, kind: 'scorch', r: r * 0.55, rot: rnd(0, 6) });
        break;
      }
      case 'hit':
        if (e.blood) {
          for (let i = 0; i < 7; i++) {
            const a = e.angle + rnd(-0.6, 0.6), s = rnd(60, 200);
            this.add('blood', e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.2, 0.45), rnd(1.5, 3));
          }
          this.decal({ x: e.x + Math.cos(e.angle) * rnd(8, 22), y: e.y + Math.sin(e.angle) * rnd(8, 22), kind: 'blood', r: rnd(3, 6), rot: rnd(0, 6) });
        }
        break;
      case 'impact':
        if (e.water) {
          for (let i = 0; i < 5; i++) this.add('splash', e.x, e.y, rnd(-50, 50), rnd(-50, 50), 0.4, 2);
          break;
        }
        for (let i = 0; i < (e.metal ? 6 : 4); i++) {
          const a = e.angle + Math.PI + rnd(-1, 1), s = rnd(60, 180);
          this.add(e.metal ? 'spark' : 'dust', e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.15, 0.4), e.metal ? 1.5 : 3, '', e.metal ? 0 : 10);
        }
        if (!e.metal) this.decal({ x: e.x, y: e.y, kind: 'hole', r: 2, rot: 0 });
        break;
      case 'death':
        this.decal({ x: e.x + Math.cos(e.angle) * 4, y: e.y + Math.sin(e.angle) * 4, kind: 'pool', r: e.dog ? 11 : 16, rot: rnd(0, 6) });
        break;
      case 'step':
        if (e.water) for (let i = 0; i < 3; i++) this.add('splash', e.x, e.y, rnd(-30, 30), rnd(-30, 30), 0.3, 1.5);
        break;
      case 'crash':
        for (let i = 0; i < 10 * e.power + 3; i++) {
          const a = rnd(0, Math.PI * 2);
          this.add('spark', e.x, e.y, Math.cos(a) * rnd(80, 260), Math.sin(a) * rnd(80, 260), rnd(0.2, 0.5), 1.5);
          this.add('debris', e.x, e.y, Math.cos(a) * rnd(40, 120), Math.sin(a) * rnd(40, 120), rnd(0.3, 0.6), 2.5);
        }
        break;
      case 'vhit':
        for (let i = 0; i < 3; i++) this.add('spark', e.x, e.y, rnd(-150, 150), rnd(-150, 150), rnd(0.1, 0.3), 1.5);
        break;
      case 'melee':
        if (e.kill) for (let i = 0; i < 8; i++) this.add('blood', e.x, e.y, rnd(-120, 120), rnd(-120, 120), rnd(0.2, 0.4), 2.5);
        break;
      case 'plant':
        this.flash(e.x, e.y, 60, 0.3, '255,60,40');
        break;
      case 'free':
        for (let i = 0; i < 8; i++) this.add('dust', e.x, e.y, rnd(-60, 60), rnd(-60, 60), 0.6, 4, '', 10);
        break;
    }
  }

  /** Efecte continue: foc, fum, urme de roți, ploaie. */
  ambient(g: Game, dt: number, view: { x0: number; y0: number; x1: number; y1: number }) {
    const inView = (x: number, y: number, m = 200) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;
    for (const v of g.vehicles) {
      if (!inView(v.x, v.y)) continue;
      const d = VEH[v.kind];
      if (v.dead) {
        if (v.burnT > -25 && Math.random() < dt * 40) {
          this.add('fire', v.x + rnd(-d.len / 3, d.len / 3), v.y + rnd(-10, 10), rnd(-15, 15), rnd(-40, -10), rnd(0.3, 0.7), rnd(8, 14), '', -8);
        }
        if (Math.random() < dt * 14) this.add('smoke', v.x + rnd(-10, 10), v.y + rnd(-10, 10), rnd(-10, 25), rnd(-40, -15), rnd(2, 4), rnd(8, 14), '', 14);
      } else if (v.hp < v.maxHp * 0.4 && Math.random() < dt * 10) {
        this.add('smoke', v.x + Math.cos(v.angle) * d.len * 0.35, v.y + Math.sin(v.angle) * d.len * 0.35, rnd(-10, 10), rnd(-30, -10), rnd(1, 2), 6, '', 12);
      }
      if (v.kind === 'boat') {
        if (Math.abs(v.speed) > 40 && Math.random() < dt * 30) {
          const bx = v.x - Math.cos(v.angle) * d.len / 2, by = v.y - Math.sin(v.angle) * d.len / 2;
          this.add('splash', bx + rnd(-6, 6), by + rnd(-6, 6), -v.vx * 0.2 + rnd(-30, 30), -v.vy * 0.2 + rnd(-30, 30), 0.6, 3, '', 10);
        }
        continue;
      }
      // urme de roți și praf
      const skid = v.skid > 70 || (v.throttle !== 0 && Math.abs(v.speed) < 60 && Math.abs(v.throttle) > 0.5 && Math.abs(v.speed) > 5);
      const prev = this.skidPrev.get(v.id);
      const back = [-1, 1].map((s) => ({
        x: v.x - Math.cos(v.angle) * d.len * 0.3 - Math.sin(v.angle) * s * d.wid * 0.42,
        y: v.y - Math.sin(v.angle) * d.len * 0.3 + Math.cos(v.angle) * s * d.wid * 0.42,
      }));
      if (skid && prev && prev.length === 2) {
        for (let i = 0; i < 2; i++) this.decal({ x: prev[i].x, y: prev[i].y, x2: back[i].x, y2: back[i].y, kind: 'skid', r: 3, rot: 0 });
      }
      this.skidPrev.set(v.id, skid ? back : []);
      if (Math.abs(v.speed) > 90 && Math.random() < dt * Math.abs(v.speed) * 0.08) {
        const t = g.grid.tileAt(v.x, v.y);
        if (t !== 12 && t !== 1) this.add('dust', back[0].x, back[0].y, -v.vx * 0.1 + rnd(-20, 20), -v.vy * 0.1 + rnd(-20, 20), rnd(0.6, 1.2), rnd(5, 9), '', 16);
      }
    }
    for (const p of g.props) {
      if (!inView(p.x, p.y)) continue;
      if (p.kind === 'campfire' && Math.random() < dt * 10) this.add('ember', p.x + rnd(-4, 4), p.y + rnd(-4, 4), rnd(-10, 10), rnd(-40, -20), rnd(0.5, 1), 1.5);
      if (p.kind === 'fueltank' && !p.alive && g.time - p.hitT < 40) {
        if (Math.random() < dt * 30) this.add('fire', p.x + rnd(-30, 30), p.y + rnd(-30, 30), rnd(-20, 20), rnd(-60, -20), rnd(0.4, 0.9), rnd(10, 20), '', -6);
        if (Math.random() < dt * 12) this.add('smoke', p.x + rnd(-20, 20), p.y + rnd(-20, 20), rnd(0, 30), rnd(-60, -20), rnd(3, 5), rnd(16, 24), '', 18);
      }
      if ((p.kind === 'generator' || p.kind === 'antenna') && !p.alive && Math.random() < dt * 6) this.add('smoke', p.x, p.y, rnd(0, 20), rnd(-30, -10), 2.5, 8, '', 12);
    }
  }

  update(dt: number) {
    const out: Particle[] = [];
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === 'blood' && Math.random() < 0.5) this.decal({ x: p.x, y: p.y, kind: 'blood', r: p.size * 0.9, rot: 0 });
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = p.kind === 'smoke' || p.kind === 'dust' ? 2.2 : p.kind === 'fire' ? 3 : p.kind === 'shell' ? 4 : 1.5;
      p.vx *= Math.exp(-drag * dt);
      p.vy *= Math.exp(-drag * dt);
      p.size = Math.max(0.5, p.size + p.grow * dt);
      p.rot += p.vr * dt;
      out.push(p);
    }
    this.parts = out;
    this.flashes = this.flashes.filter((f) => (f.life -= dt) > 0);
    for (const d of this.decals) d.t += dt;
  }

  drawDecals(x: CanvasRenderingContext2D, view: { x0: number; y0: number; x1: number; y1: number }) {
    for (const d of this.decals) {
      if (d.x < view.x0 - 80 || d.x > view.x1 + 80 || d.y < view.y0 - 80 || d.y > view.y1 + 80) continue;
      switch (d.kind) {
        case 'pool': {
          const r = d.r * Math.min(1, 0.3 + d.t / 4);
          x.fillStyle = 'rgba(92,10,8,0.72)';
          x.beginPath();
          x.ellipse(d.x, d.y, r, r * 0.75, d.rot, 0, Math.PI * 2);
          x.fill();
          x.fillStyle = 'rgba(60,5,5,0.5)';
          x.beginPath();
          x.ellipse(d.x + 3, d.y + 2, r * 0.55, r * 0.4, d.rot, 0, Math.PI * 2);
          x.fill();
          break;
        }
        case 'blood':
          x.fillStyle = 'rgba(100,12,10,0.6)';
          x.beginPath();
          x.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          x.fill();
          break;
        case 'scorch': {
          const g = x.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
          g.addColorStop(0, 'rgba(15,12,10,0.75)');
          g.addColorStop(0.7, 'rgba(25,20,15,0.4)');
          g.addColorStop(1, 'rgba(25,20,15,0)');
          x.fillStyle = g;
          x.beginPath();
          x.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          x.fill();
          break;
        }
        case 'hole':
          x.fillStyle = 'rgba(20,18,15,0.6)';
          x.beginPath();
          x.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          x.fill();
          break;
        case 'skid':
          x.strokeStyle = 'rgba(25,20,15,0.28)';
          x.lineWidth = 4;
          x.beginPath();
          x.moveTo(d.x, d.y);
          x.lineTo(d.x2!, d.y2!);
          x.stroke();
          break;
        default:
          break;
      }
    }
  }

  drawParticles(x: CanvasRenderingContext2D) {
    for (const p of this.parts) {
      const a = p.life / p.max;
      switch (p.kind) {
        case 'smoke':
          x.fillStyle = `rgba(70,70,68,${0.35 * a})`;
          x.beginPath();
          x.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          x.fill();
          break;
        case 'dust':
          x.fillStyle = `rgba(150,130,95,${0.35 * a})`;
          x.beginPath();
          x.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          x.fill();
          break;
        case 'splash':
          x.fillStyle = `rgba(220,240,245,${0.7 * a})`;
          x.beginPath();
          x.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          x.fill();
          break;
        case 'blood':
          x.fillStyle = `rgba(130,15,12,${a})`;
          x.beginPath();
          x.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          x.fill();
          break;
        case 'shell':
          x.save();
          x.translate(p.x, p.y);
          x.rotate(p.rot);
          x.fillStyle = '#c9a040';
          x.fillRect(-2, -1, 4, 2);
          x.restore();
          break;
        case 'debris':
          x.fillStyle = `rgba(40,35,30,${a})`;
          x.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          break;
        default:
          break;
      }
    }
    x.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      const a = p.life / p.max;
      if (p.kind === 'fire') {
        const g = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        g.addColorStop(0, `rgba(255,230,150,${0.9 * a})`);
        g.addColorStop(0.4, `rgba(255,140,40,${0.6 * a})`);
        g.addColorStop(1, 'rgba(200,40,10,0)');
        x.fillStyle = g;
        x.beginPath();
        x.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        x.fill();
      } else if (p.kind === 'spark' || p.kind === 'ember') {
        x.strokeStyle = `rgba(255,${p.kind === 'ember' ? 150 : 210},90,${a})`;
        x.lineWidth = p.size;
        x.beginPath();
        x.moveTo(p.x, p.y);
        x.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        x.stroke();
      }
    }
    for (const f of this.flashes) {
      const a = f.life / f.max;
      const r = f.r * 0.35;
      const g = x.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, `rgba(${f.color},${0.8 * a})`);
      g.addColorStop(1, `rgba(${f.color},0)`);
      x.fillStyle = g;
      x.beginPath();
      x.arc(f.x, f.y, r, 0, Math.PI * 2);
      x.fill();
    }
    x.globalCompositeOperation = 'source-over';
  }
}
