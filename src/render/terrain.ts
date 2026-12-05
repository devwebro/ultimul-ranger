import { hash2 } from '../core/rng';
import type { Building, World } from '../world/gen';
import { MAP, T, TILE, TP } from '../world/tiles';

export const CH = 16;
export const CPX = CH * TILE;
const NCH = Math.ceil(MAP / CH);

const mk = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

const rgb = (c: [number, number, number], k = 1, a = 1) => `rgba(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)},${a})`;

/** Culoarea de bază pentru amestec (zidurile și gardurile iau culoarea solului). */
function blendColor(t: number): [number, number, number] {
  if (t === T.WALL) return TP[T.FLOOR].color;
  if (t === T.FENCE) return TP[T.GRASS].color;
  if (t === T.BRIDGE) return TP[T.SHALLOW].color;
  if (t === T.RUIN) return TP[T.STONE].color;
  return TP[t].color;
}

class LRU {
  map = new Map<number, HTMLCanvasElement | null>();
  constructor(public max: number) {}
  get(k: number): HTMLCanvasElement | null | undefined {
    const v = this.map.get(k);
    if (v !== undefined) {
      this.map.delete(k);
      this.map.set(k, v);
    }
    return v;
  }
  set(k: number, v: HTMLCanvasElement | null) {
    this.map.set(k, v);
    while (this.map.size > this.max) {
      const first = this.map.keys().next().value as number;
      this.map.delete(first);
    }
  }
}

export class Terrain {
  private ground = new LRU(44);
  private foliage = new LRU(44);
  private noise: HTMLCanvasElement;
  treeSprites: HTMLCanvasElement[] = [];
  palmSprites: HTMLCanvasElement[] = [];
  roofs: HTMLCanvasElement[] = [];
  minimap: HTMLCanvasElement;

  constructor(public world: World) {
    this.noise = this.makeNoise();
    for (let i = 0; i < 6; i++) this.treeSprites.push(this.makeTree(i));
    for (let i = 0; i < 4; i++) this.palmSprites.push(this.makePalm(i));
    this.roofs = world.buildings.map((b) => this.makeRoof(b));
    this.minimap = this.makeMinimap();
  }

  private makeNoise(): HTMLCanvasElement {
    const c = mk(256, 256);
    const x = c.getContext('2d')!;
    const img = x.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const px = i % 256, py = (i / 256) | 0;
      const n = hash2(px, py, 9) * 0.6 + hash2(px >> 2, py >> 2, 10) * 0.25 + hash2(px >> 4, py >> 4, 11) * 0.15;
      const v = Math.round(n * 255);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  private makeMinimap(): HTMLCanvasElement {
    const c = mk(MAP, MAP);
    const x = c.getContext('2d')!;
    const img = x.createImageData(MAP, MAP);
    for (let i = 0; i < MAP * MAP; i++) {
      const t = this.world.tiles[i];
      let col = TP[t].color;
      if (t === T.WALL) col = [40, 36, 32];
      if (t === T.FLOOR) col = [150, 120, 80];
      const k = t === T.JUNGLE ? 0.85 : 1.08;
      img.data[i * 4] = Math.min(255, col[0] * k);
      img.data[i * 4 + 1] = Math.min(255, col[1] * k);
      img.data[i * 4 + 2] = Math.min(255, col[2] * k);
      img.data[i * 4 + 3] = 255;
      if (this.world.treeAt[i] && t !== T.SAND) {
        img.data[i * 4] *= 0.75;
        img.data[i * 4 + 1] *= 0.82;
        img.data[i * 4 + 2] *= 0.75;
      }
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  // ---------- copaci ----------

  private makeTree(v: number): HTMLCanvasElement {
    const R = 64;
    const c = mk(R * 2 + 16, R * 2 + 16);
    const x = c.getContext('2d')!;
    x.translate(R + 8, R + 8);
    const palettes: [string, string, string, string][] = [
      ['#1d3a1c', '#2d5527', '#43733a', '#6e9a52'],
      ['#22381a', '#36522a', '#55713b', '#8aa35a'],
      ['#183428', '#25503a', '#3a6d4e', '#64946a'],
      ['#2a3a18', '#405522', '#5d7630', '#93a85a'],
      ['#1b3320', '#2b4c2b', '#46703f', '#79a35e'],
      ['#26341c', '#3b4e26', '#5a6c34', '#8e9c58'],
    ];
    const [d0, d1, d2, d3] = palettes[v];
    const blobs: [number, number, number][] = [];
    const n = 9 + (v % 3) * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash2(i, v, 1) * 0.6;
      const rr = R * (0.38 + hash2(i, v, 2) * 0.22);
      blobs.push([Math.cos(a) * rr, Math.sin(a) * rr, R * (0.32 + hash2(i, v, 3) * 0.16)]);
    }
    blobs.push([0, 0, R * 0.55]);
    // umbra interioară
    x.fillStyle = d0;
    for (const [bx, by, br] of blobs) {
      x.beginPath();
      x.arc(bx, by, br, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = d1;
    for (const [bx, by, br] of blobs) {
      x.beginPath();
      x.arc(bx - br * 0.12, by - br * 0.14, br * 0.86, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = d2;
    for (const [bx, by, br] of blobs) {
      x.beginPath();
      x.arc(bx - br * 0.25, by - br * 0.28, br * 0.6, 0, Math.PI * 2);
      x.fill();
    }
    // frunze
    for (let i = 0; i < 260; i++) {
      const a = hash2(i, v, 5) * Math.PI * 2;
      const rr = Math.sqrt(hash2(i, v, 6)) * R * 0.92;
      const lx = Math.cos(a) * rr, ly = Math.sin(a) * rr;
      const lit = (-lx - ly) / (R * 1.4);
      x.fillStyle = lit > 0.15 ? d3 : lit > -0.2 ? d2 : d1;
      x.globalAlpha = 0.55 + hash2(i, v, 7) * 0.4;
      x.beginPath();
      x.ellipse(lx, ly, 3 + hash2(i, v, 8) * 3, 1.6 + hash2(i, v, 9) * 1.5, a * 2, 0, Math.PI * 2);
      x.fill();
    }
    x.globalAlpha = 1;
    const g = x.createRadialGradient(-R * 0.3, -R * 0.3, 0, 0, 0, R * 1.05);
    g.addColorStop(0, 'rgba(255,255,220,0.12)');
    g.addColorStop(0.6, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,10,0,0.35)');
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = g;
    x.fillRect(-R - 8, -R - 8, R * 2 + 16, R * 2 + 16);
    return c;
  }

  private makePalm(v: number): HTMLCanvasElement {
    const R = 64;
    const c = mk(R * 2 + 16, R * 2 + 16);
    const x = c.getContext('2d')!;
    x.translate(R + 8, R + 8);
    const n = 8 + v;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash2(i, v, 21) * 0.4;
      const len = R * (0.78 + hash2(i, v, 22) * 0.22);
      const bend = (hash2(i, v, 23) - 0.5) * 0.6;
      const ex = Math.cos(a) * len, ey = Math.sin(a) * len;
      const cx = Math.cos(a + bend) * len * 0.55, cy = Math.sin(a + bend) * len * 0.55;
      const lit = (-Math.cos(a) - Math.sin(a)) * 0.5;
      for (let s = 1; s <= 14; s++) {
        const t = s / 15;
        const px = 2 * (1 - t) * t * cx + t * t * ex, py = 2 * (1 - t) * t * cy + t * t * ey;
        const tx = 2 * (1 - t) * cx + 2 * t * (ex - cx), ty = 2 * (1 - t) * cy + 2 * t * (ey - cy);
        const tl = Math.hypot(tx, ty) || 1;
        const nx = -ty / tl, ny = tx / tl;
        const leaf = 13 * Math.sin(t * Math.PI) + 3;
        x.strokeStyle = lit > 0 ? '#5f8f3c' : '#3d6a2b';
        x.lineWidth = 2.2;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + nx * leaf + tx / tl * 4, py + ny * leaf + ty / tl * 4);
        x.moveTo(px, py);
        x.lineTo(px - nx * leaf + tx / tl * 4, py - ny * leaf + ty / tl * 4);
        x.stroke();
      }
      x.strokeStyle = '#4d6b2a';
      x.lineWidth = 2.5;
      x.beginPath();
      x.moveTo(0, 0);
      x.quadraticCurveTo(cx, cy, ex, ey);
      x.stroke();
    }
    x.fillStyle = '#5a4126';
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      x.arc(Math.cos(i * 1.7) * 5, Math.sin(i * 1.7) * 5, 4, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#6f7a36';
    x.beginPath();
    x.arc(0, 0, 5, 0, Math.PI * 2);
    x.fill();
    return c;
  }

  // ---------- acoperișuri ----------

  private makeRoof(b: Building): HTMLCanvasElement {
    const W = b.w * TILE + 8, H = b.h * TILE + 8;
    const c = mk(W, H);
    const x = c.getContext('2d')!;
    const horiz = b.w >= b.h;
    const seed = b.id * 13;
    const half = (light: string, dark: string) => {
      x.fillStyle = light;
      if (horiz) x.fillRect(0, 0, W, H / 2);
      else x.fillRect(0, 0, W / 2, H);
      x.fillStyle = dark;
      if (horiz) x.fillRect(0, H / 2, W, H / 2);
      else x.fillRect(W / 2, 0, W / 2, H);
    };
    if (b.roof === 'thatch') {
      half('#b99a5e', '#94773f');
      x.lineWidth = 1.4;
      for (let i = 0; i < W * H / 40; i++) {
        const px = hash2(i, seed, 1) * W, py = hash2(i, seed, 2) * H;
        const top = horiz ? py < H / 2 : px < W / 2;
        x.strokeStyle = top ? (hash2(i, seed, 3) < 0.5 ? '#d4b878' : '#a5874d') : hash2(i, seed, 3) < 0.5 ? '#7c6233' : '#a08245';
        const len = 6 + hash2(i, seed, 4) * 8;
        x.beginPath();
        x.moveTo(px, py);
        if (horiz) x.lineTo(px + (hash2(i, seed, 5) - 0.5) * 3, py + (top ? -len : len));
        else x.lineTo(px + (top ? -len : len), py + (hash2(i, seed, 5) - 0.5) * 3);
        x.stroke();
      }
      x.strokeStyle = '#6e5527';
      x.lineWidth = 4;
      x.beginPath();
      if (horiz) {
        x.moveTo(4, H / 2);
        x.lineTo(W - 4, H / 2);
      } else {
        x.moveTo(W / 2, 4);
        x.lineTo(W / 2, H - 4);
      }
      x.stroke();
    } else if (b.roof === 'metal') {
      const rust = hash2(b.id, 3, 3) < 0.5;
      half(rust ? '#8f7058' : '#77806f', rust ? '#6b4f3c' : '#56604f');
      x.lineWidth = 1;
      const step = 6;
      for (let i = 0; i < (horiz ? W : H); i += step) {
        x.strokeStyle = 'rgba(255,255,255,0.12)';
        x.beginPath();
        if (horiz) {
          x.moveTo(i, 0);
          x.lineTo(i, H);
        } else {
          x.moveTo(0, i);
          x.lineTo(W, i);
        }
        x.stroke();
        x.strokeStyle = 'rgba(0,0,0,0.18)';
        x.beginPath();
        if (horiz) {
          x.moveTo(i + 3, 0);
          x.lineTo(i + 3, H);
        } else {
          x.moveTo(0, i + 3);
          x.lineTo(W, i + 3);
        }
        x.stroke();
      }
      for (let i = 0; i < 6; i++) {
        x.fillStyle = `rgba(${rust ? '90,50,25' : '110,70,40'},${0.15 + hash2(i, seed, 8) * 0.2})`;
        x.beginPath();
        x.ellipse(hash2(i, seed, 6) * W, hash2(i, seed, 7) * H, 6 + hash2(i, seed, 9) * 14, 4 + hash2(i, seed, 10) * 8, 0, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = 'rgba(30,30,30,0.5)';
      if (horiz) x.fillRect(0, H / 2 - 2, W, 4);
      else x.fillRect(W / 2 - 2, 0, 4, H);
    } else if (b.roof === 'concrete') {
      x.fillStyle = '#8d8d86';
      x.fillRect(0, 0, W, H);
      x.fillStyle = '#a3a39b';
      x.fillRect(6, 6, W - 12, H - 12);
      x.globalAlpha = 0.3;
      x.drawImage(this.noise, 0, 0, W, H);
      x.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        x.fillStyle = `rgba(60,60,55,${0.15 + hash2(i, seed, 11) * 0.15})`;
        x.beginPath();
        x.ellipse(hash2(i, seed, 12) * W, hash2(i, seed, 13) * H, 10 + hash2(i, seed, 14) * 20, 6 + hash2(i, seed, 15) * 10, 0, 0, Math.PI * 2);
        x.fill();
      }
      const boxes = Math.max(1, Math.floor((b.w * b.h) / 30));
      for (let i = 0; i < boxes; i++) {
        const bx = 12 + hash2(i, seed, 16) * (W - 40), by = 12 + hash2(i, seed, 17) * (H - 40);
        x.fillStyle = 'rgba(0,0,0,0.3)';
        x.fillRect(bx + 4, by + 4, 20, 16);
        x.fillStyle = '#bdbdb4';
        x.fillRect(bx, by, 20, 16);
        x.strokeStyle = '#6d6d66';
        x.strokeRect(bx + 0.5, by + 0.5, 19, 15);
        x.beginPath();
        x.arc(bx + 10, by + 8, 5, 0, Math.PI * 2);
        x.stroke();
      }
      x.strokeStyle = '#5f5f58';
      x.lineWidth = 2;
      x.strokeRect(3, 3, W - 6, H - 6);
    } else {
      half('#b2553a', '#8c3d27');
      x.strokeStyle = 'rgba(60,20,10,0.45)';
      x.lineWidth = 1;
      for (let i = 0; i < (horiz ? H : W); i += 7) {
        x.beginPath();
        if (horiz) {
          x.moveTo(0, i);
          x.lineTo(W, i);
        } else {
          x.moveTo(i, 0);
          x.lineTo(i, H);
        }
        x.stroke();
      }
      for (let i = 0; i < (horiz ? W : H); i += 9) {
        for (let j = 0; j < (horiz ? H : W); j += 14) {
          x.beginPath();
          if (horiz) {
            x.moveTo(i + ((j / 7) % 2) * 4, j);
            x.lineTo(i + ((j / 7) % 2) * 4, j + 7);
          } else {
            x.moveTo(j, i + ((j / 7) % 2) * 4);
            x.lineTo(j + 7, i + ((j / 7) % 2) * 4);
          }
          x.stroke();
        }
      }
    }
    x.strokeStyle = 'rgba(0,0,0,0.35)';
    x.lineWidth = 2;
    x.strokeRect(1, 1, W - 2, H - 2);
    return c;
  }

  // ---------- bucățile de teren ----------

  getGround(cx: number, cy: number): HTMLCanvasElement | null {
    if (cx < 0 || cy < 0 || cx >= NCH || cy >= NCH) return null;
    const k = cy * NCH + cx;
    let c = this.ground.get(k);
    if (c === undefined) {
      c = this.renderGround(cx, cy);
      this.ground.set(k, c);
    }
    return c;
  }

  getFoliage(cx: number, cy: number): HTMLCanvasElement | null {
    if (cx < 0 || cy < 0 || cx >= NCH || cy >= NCH) return null;
    const k = cy * NCH + cx;
    let c = this.foliage.get(k);
    if (c === undefined) {
      c = this.renderFoliage(cx, cy);
      this.foliage.set(k, c);
    }
    return c;
  }

  hasChunk(cx: number, cy: number): boolean {
    return this.ground.map.has(cy * NCH + cx);
  }

  private tile(tx: number, ty: number): number {
    return this.world.grid.tile(tx, ty);
  }

  private renderGround(cx: number, cy: number): HTMLCanvasElement {
    const c = mk(CPX, CPX);
    const x = c.getContext('2d')!;
    const tx0 = cx * CH, ty0 = cy * CH;
    // 1. culorile amestecate
    const S = CH + 4;
    const small = mk(S, S);
    const sx = small.getContext('2d')!;
    const img = sx.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const tx = tx0 + i - 2, ty = ty0 + j - 2;
      const t = this.tile(tx, ty);
      const col = blendColor(t);
      const v = 0.92 + hash2(tx, ty, 77) * 0.14;
      const o = (j * S + i) * 4;
      img.data[o] = Math.min(255, col[0] * v);
      img.data[o + 1] = Math.min(255, col[1] * v);
      img.data[o + 2] = Math.min(255, col[2] * v);
      img.data[o + 3] = 255;
    }
    sx.putImageData(img, 0, 0);
    x.imageSmoothingEnabled = true;
    x.drawImage(small, 0, 0, S, S, -2 * TILE, -2 * TILE, S * TILE, S * TILE);
    // 2. textura
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.32;
    for (let yy = 0; yy < CPX; yy += 256) for (let xx = 0; xx < CPX; xx += 256) x.drawImage(this.noise, xx, yy);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';

    // 3. detalii pe dale
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const tx = tx0 + i, ty = ty0 + j;
      const t = this.tile(tx, ty);
      this.tileDetail(x, t, tx, ty, i * TILE, j * TILE);
    }
    // 4. șanțurile drumurilor
    x.lineCap = 'round';
    for (const e of this.world.edges) {
      for (const off of [-7, 7]) {
        x.strokeStyle = 'rgba(70,50,30,0.22)';
        x.lineWidth = 3;
        x.beginPath();
        let started = false;
        for (let i = 0; i < e.pts.length; i++) {
          const p = e.pts[i];
          const q = e.pts[Math.min(e.pts.length - 1, i + 1)], r = e.pts[Math.max(0, i - 1)];
          const dx = q.x - r.x, dy = q.y - r.y, l = Math.hypot(dx, dy) || 1;
          const px = p.x - tx0 * TILE + (-dy / l) * off, py = p.y - ty0 * TILE + (dx / l) * off;
          if (px < -100 || py < -100 || px > CPX + 100 || py > CPX + 100) {
            started = false;
            continue;
          }
          if (!started) x.moveTo(px, py);
          else x.lineTo(px, py);
          started = true;
        }
        x.stroke();
      }
    }
    // 5. decoruri
    for (const d of this.world.decor) {
      const dx = d.x - tx0 * TILE, dy = d.y - ty0 * TILE;
      if (dx > CPX || dy > CPX || dx + d.w < 0 || dy + d.h < 0) continue;
      x.save();
      x.translate(dx, dy);
      if (d.kind === 'runway') {
        x.fillStyle = 'rgba(240,240,230,0.75)';
        for (let i = 60; i < d.w - 60; i += 70) x.fillRect(i, d.h / 2 - 2, 36, 4);
        x.fillRect(10, 8, d.w - 20, 3);
        x.fillRect(10, d.h - 11, d.w - 20, 3);
        for (let k = 0; k < 6; k++) {
          x.fillRect(16, 20 + k * 25, 34, 8);
          x.fillRect(d.w - 50, 20 + k * 25, 34, 8);
        }
        x.fillStyle = 'rgba(20,20,20,0.18)';
        for (let i = 0; i < 30; i++) x.fillRect(hash2(i, 5, 5) * d.w, d.h * 0.3 + hash2(i, 6, 6) * d.h * 0.4, 30 + hash2(i, 7, 7) * 60, 3);
      } else if (d.kind === 'helipad') {
        const cx2 = d.w / 2 + 16, cy2 = d.h / 2 + 16;
        x.strokeStyle = 'rgba(240,220,60,0.8)';
        x.lineWidth = 5;
        x.beginPath();
        x.arc(cx2, cy2, 54, 0, Math.PI * 2);
        x.stroke();
        x.fillStyle = 'rgba(240,240,230,0.85)';
        x.fillRect(cx2 - 20, cy2 - 26, 9, 52);
        x.fillRect(cx2 + 11, cy2 - 26, 9, 52);
        x.fillRect(cx2 - 12, cy2 - 4, 24, 8);
      }
      x.restore();
    }
    // 6. umbre: clădiri și copaci
    x.fillStyle = 'rgba(10,20,10,0.32)';
    for (const b of this.world.buildings) {
      const bx = b.x * TILE - tx0 * TILE, by = b.y * TILE - ty0 * TILE;
      if (bx > CPX + 40 || by > CPX + 40 || bx + b.w * TILE < -40 || by + b.h * TILE < -40) continue;
      x.beginPath();
      x.moveTo(bx + b.w * TILE + 4, by - 4);
      x.lineTo(bx + b.w * TILE + 18, by + 12);
      x.lineTo(bx + b.w * TILE + 18, by + b.h * TILE + 18);
      x.lineTo(bx + 10, by + b.h * TILE + 18);
      x.lineTo(bx - 4, by + b.h * TILE + 4);
      x.lineTo(bx + b.w * TILE + 4, by + b.h * TILE + 4);
      x.closePath();
      x.fill();
    }
    const R = 6;
    for (let ty = ty0 - R; ty < ty0 + CH + R; ty++) for (let tx = tx0 - R; tx < tx0 + CH + R; tx++) {
      const tr = this.world.grid.treeIn(tx, ty);
      if (!tr) continue;
      const wt = tr as unknown as { r: number; x: number; y: number };
      const sx2 = wt.x - tx0 * TILE + wt.r * 0.32, sy2 = wt.y - ty0 * TILE + wt.r * 0.38;
      const g = x.createRadialGradient(sx2, sy2, wt.r * 0.2, sx2, sy2, wt.r * 1.05);
      g.addColorStop(0, 'rgba(5,20,5,0.42)');
      g.addColorStop(1, 'rgba(5,20,5,0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(sx2, sy2, wt.r * 1.05, 0, Math.PI * 2);
      x.fill();
    }
    return c;
  }

  private tileDetail(x: CanvasRenderingContext2D, t: number, tx: number, ty: number, px: number, py: number) {
    const h = (k: number) => hash2(tx, ty, k);
    switch (t) {
      case T.GRASS: {
        x.lineWidth = 1.2;
        for (let k = 0; k < 7; k++) {
          const gx = px + h(k) * TILE, gy = py + h(k + 20) * TILE;
          x.strokeStyle = h(k + 40) < 0.5 ? 'rgba(60,90,30,0.55)' : 'rgba(140,165,80,0.45)';
          x.beginPath();
          x.moveTo(gx, gy);
          x.lineTo(gx + (h(k + 60) - 0.5) * 4, gy - 4 - h(k + 80) * 4);
          x.stroke();
        }
        if (h(99) < 0.06) {
          x.fillStyle = h(98) < 0.5 ? '#e8e2c0' : '#e2c94c';
          for (let k = 0; k < 3; k++) {
            x.beginPath();
            x.arc(px + 8 + h(k + 100) * 16, py + 8 + h(k + 110) * 16, 1.6, 0, Math.PI * 2);
            x.fill();
          }
        }
        break;
      }
      case T.TALLGRASS:
      case T.BUSH:
      case T.JUNGLE: {
        x.fillStyle = t === T.JUNGLE ? 'rgba(20,35,15,0.35)' : 'rgba(40,60,25,0.25)';
        for (let k = 0; k < 4; k++) {
          x.beginPath();
          x.ellipse(px + h(k) * TILE, py + h(k + 5) * TILE, 4 + h(k + 9) * 5, 3 + h(k + 13) * 3, h(k + 17) * 3, 0, Math.PI * 2);
          x.fill();
        }
        if (t === T.JUNGLE) {
          x.fillStyle = 'rgba(90,70,40,0.3)';
          for (let k = 0; k < 5; k++) {
            x.beginPath();
            x.ellipse(px + h(k + 30) * TILE, py + h(k + 35) * TILE, 2.5, 1.2, h(k + 40) * 3, 0, Math.PI * 2);
            x.fill();
          }
        }
        break;
      }
      case T.SAND: {
        for (let k = 0; k < 9; k++) {
          x.fillStyle = h(k + 50) < 0.5 ? 'rgba(120,100,60,0.3)' : 'rgba(255,245,210,0.35)';
          x.fillRect(px + h(k) * TILE, py + h(k + 10) * TILE, 1.5, 1.5);
        }
        if (h(70) < 0.04) {
          x.fillStyle = '#efe6d4';
          x.beginPath();
          x.ellipse(px + 16, py + 16, 3, 2, h(71) * 3, 0, Math.PI * 2);
          x.fill();
        }
        break;
      }
      case T.MUD: {
        x.fillStyle = 'rgba(50,38,22,0.35)';
        x.beginPath();
        x.ellipse(px + 8 + h(1) * 16, py + 8 + h(2) * 16, 6 + h(3) * 6, 4 + h(4) * 3, h(5) * 3, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = 'rgba(200,210,220,0.12)';
        x.beginPath();
        x.ellipse(px + 10 + h(6) * 12, py + 10 + h(7) * 12, 4, 1.5, 0.3, 0, Math.PI * 2);
        x.fill();
        break;
      }
      case T.ROAD: {
        for (let k = 0; k < 6; k++) {
          x.fillStyle = h(k + 50) < 0.5 ? 'rgba(90,70,45,0.35)' : 'rgba(190,170,130,0.35)';
          x.beginPath();
          x.arc(px + h(k) * TILE, py + h(k + 10) * TILE, 1 + h(k + 20) * 1.5, 0, Math.PI * 2);
          x.fill();
        }
        break;
      }
      case T.DEEP:
      case T.SHALLOW: {
        x.strokeStyle = t === T.DEEP ? 'rgba(120,180,190,0.12)' : 'rgba(200,235,225,0.14)';
        x.lineWidth = 1;
        x.beginPath();
        const wy = py + h(1) * TILE;
        x.moveTo(px + h(2) * 10, wy);
        x.quadraticCurveTo(px + 16, wy - 3, px + 22 + h(3) * 10, wy);
        x.stroke();
        break;
      }
      case T.CONCRETE: {
        x.fillStyle = rgb(TP[T.CONCRETE].color, 0.95 + h(1) * 0.1);
        x.fillRect(px, py, TILE, TILE);
        x.globalAlpha = 0.25;
        x.drawImage(this.noise, (tx * 32) % 224, (ty * 32) % 224, 32, 32, px, py, TILE, TILE);
        x.globalAlpha = 1;
        x.strokeStyle = 'rgba(60,60,55,0.3)';
        x.lineWidth = 1;
        if (tx % 3 === 0) {
          x.beginPath();
          x.moveTo(px + 0.5, py);
          x.lineTo(px + 0.5, py + TILE);
          x.stroke();
        }
        if (ty % 3 === 0) {
          x.beginPath();
          x.moveTo(px, py + 0.5);
          x.lineTo(px + TILE, py + 0.5);
          x.stroke();
        }
        if (h(5) < 0.12) {
          x.fillStyle = 'rgba(30,30,25,0.2)';
          x.beginPath();
          x.ellipse(px + 16, py + 16, 8 + h(6) * 10, 5 + h(7) * 6, h(8) * 3, 0, Math.PI * 2);
          x.fill();
        }
        break;
      }
      case T.FLOOR: {
        x.fillStyle = h(3) < 0.5 ? '#7c5d3d' : '#755738';
        x.fillRect(px, py, TILE, TILE);
        x.strokeStyle = 'rgba(40,25,12,0.5)';
        x.lineWidth = 1;
        for (let k = 0; k < 4; k++) {
          x.beginPath();
          x.moveTo(px, py + k * 8 + 0.5);
          x.lineTo(px + TILE, py + k * 8 + 0.5);
          x.stroke();
        }
        x.beginPath();
        x.moveTo(px + ((tx * 7 + ty * 3) % 4) * 8 + 0.5, py);
        x.lineTo(px + ((tx * 7 + ty * 3) % 4) * 8 + 0.5, py + TILE);
        x.stroke();
        break;
      }
      case T.WALL: {
        x.fillStyle = '#3f3a34';
        x.fillRect(px, py, TILE, TILE);
        x.fillStyle = '#5b544b';
        x.fillRect(px + 2, py + 2, TILE - 4, TILE - 8);
        x.fillStyle = 'rgba(0,0,0,0.25)';
        x.fillRect(px, py + TILE - 6, TILE, 6);
        break;
      }
      case T.ROCK: {
        for (let k = 0; k < 3; k++) {
          const bx = px + 4 + h(k) * 24, by = py + 4 + h(k + 5) * 24, br = 8 + h(k + 9) * 9;
          x.fillStyle = 'rgba(30,30,28,0.45)';
          x.beginPath();
          x.ellipse(bx + 4, by + 5, br, br * 0.8, 0, 0, Math.PI * 2);
          x.fill();
          x.fillStyle = h(k + 13) < 0.5 ? '#6f6e66' : '#7c7a70';
          x.beginPath();
          for (let s = 0; s < 7; s++) {
            const a = (s / 7) * Math.PI * 2;
            const rr = br * (0.75 + hash2(tx * 7 + k, ty * 5 + s, 3) * 0.3);
            if (s === 0) x.moveTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr * 0.85);
            else x.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr * 0.85);
          }
          x.closePath();
          x.fill();
          x.fillStyle = 'rgba(255,255,240,0.16)';
          x.beginPath();
          x.ellipse(bx - br * 0.25, by - br * 0.3, br * 0.45, br * 0.3, -0.4, 0, Math.PI * 2);
          x.fill();
        }
        break;
      }
      case T.RUIN: {
        x.fillStyle = '#8b8467';
        x.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        x.strokeStyle = 'rgba(40,40,30,0.5)';
        x.strokeRect(px + 1.5, py + 1.5, TILE - 3, 14);
        x.strokeRect(px + 1.5, py + 16.5, TILE - 3, 14);
        x.fillStyle = 'rgba(70,110,50,0.45)';
        for (let k = 0; k < 3; k++) {
          x.beginPath();
          x.arc(px + h(k) * TILE, py + h(k + 4) * TILE, 3 + h(k + 8) * 4, 0, Math.PI * 2);
          x.fill();
        }
        x.fillStyle = 'rgba(0,0,0,0.25)';
        x.fillRect(px + 2, py + TILE - 5, TILE - 4, 4);
        break;
      }
      case T.STONE: {
        x.strokeStyle = 'rgba(60,55,40,0.45)';
        x.lineWidth = 1;
        x.strokeRect(px + 0.5, py + 0.5, 16, 16);
        x.strokeRect(px + 16.5, py + 0.5, 15, 16);
        x.strokeRect(px + 0.5, py + 16.5, 31, 15);
        if (h(1) < 0.3) {
          x.fillStyle = 'rgba(70,110,50,0.35)';
          x.beginPath();
          x.arc(px + h(2) * 32, py + h(3) * 32, 5, 0, Math.PI * 2);
          x.fill();
        }
        break;
      }
      case T.FENCE: {
        x.strokeStyle = 'rgba(40,40,40,0.25)';
        x.lineWidth = 3;
        const horiz = TP[this.tile(tx - 1, ty)] === TP[T.FENCE] || this.tile(tx + 1, ty) === T.FENCE;
        x.beginPath();
        if (horiz) {
          x.moveTo(px, py + 20);
          x.lineTo(px + TILE, py + 20);
        } else {
          x.moveTo(px + 20, py);
          x.lineTo(px + 20, py + TILE);
        }
        x.stroke();
        x.strokeStyle = '#8d8d84';
        x.lineWidth = 1;
        for (let k = 0; k < 4; k++) {
          x.beginPath();
          if (horiz) {
            x.moveTo(px + k * 8, py + 12);
            x.lineTo(px + k * 8 + 8, py + 20);
            x.moveTo(px + k * 8 + 8, py + 12);
            x.lineTo(px + k * 8, py + 20);
          } else {
            x.moveTo(px + 12, py + k * 8);
            x.lineTo(px + 20, py + k * 8 + 8);
            x.moveTo(px + 20, py + k * 8);
            x.lineTo(px + 12, py + k * 8 + 8);
          }
          x.stroke();
        }
        x.fillStyle = '#4a4a44';
        if (horiz) x.fillRect(px + 14, py + 12, 4, 9);
        else x.fillRect(px + 12, py + 14, 9, 4);
        x.strokeStyle = '#b0b0a6';
        x.lineWidth = 1.5;
        x.beginPath();
        if (horiz) {
          x.moveTo(px, py + 12);
          x.lineTo(px + TILE, py + 12);
          x.moveTo(px, py + 20);
          x.lineTo(px + TILE, py + 20);
        } else {
          x.moveTo(px + 12, py);
          x.lineTo(px + 12, py + TILE);
          x.moveTo(px + 20, py);
          x.lineTo(px + 20, py + TILE);
        }
        x.stroke();
        break;
      }
      case T.BRIDGE: {
        const horiz = this.tile(tx - 1, ty) === T.BRIDGE || this.tile(tx + 1, ty) === T.BRIDGE;
        x.fillStyle = 'rgba(0,0,0,0.3)';
        x.fillRect(px + 4, py + 6, TILE, TILE);
        x.fillStyle = '#7a5a36';
        x.fillRect(px, py, TILE, TILE);
        x.strokeStyle = 'rgba(40,25,10,0.6)';
        x.lineWidth = 1;
        for (let k = 0; k < 5; k++) {
          x.beginPath();
          if (horiz) {
            x.moveTo(px + k * 7 + 0.5, py);
            x.lineTo(px + k * 7 + 0.5, py + TILE);
          } else {
            x.moveTo(px, py + k * 7 + 0.5);
            x.lineTo(px + TILE, py + k * 7 + 0.5);
          }
          x.stroke();
        }
        x.fillStyle = 'rgba(255,230,180,0.08)';
        x.fillRect(px, py, TILE, 4);
        break;
      }
      case T.FIELD: {
        x.fillStyle = 'rgba(80,60,35,0.35)';
        for (let k = 0; k < 2; k++) x.fillRect(px, py + k * 16 + 10, TILE, 5);
        break;
      }
    }
  }

  private renderFoliage(cx: number, cy: number): HTMLCanvasElement | null {
    const tx0 = cx * CH, ty0 = cy * CH;
    let any = false;
    for (let j = 0; j < CH && !any; j++) for (let i = 0; i < CH; i++) {
      const t = this.tile(tx0 + i, ty0 + j);
      if (t === T.BUSH || t === T.TALLGRASS || t === T.JUNGLE || t === T.FIELD) {
        any = true;
        break;
      }
    }
    if (!any) return null;
    const PAD = 16;
    const c = mk(CPX + PAD * 2, CPX + PAD * 2);
    const x = c.getContext('2d')!;
    x.translate(PAD, PAD);
    for (let j = -1; j <= CH; j++) for (let i = -1; i <= CH; i++) {
      const tx = tx0 + i, ty = ty0 + j;
      const t = this.tile(tx, ty);
      const px = i * TILE, py = j * TILE;
      const h = (k: number) => hash2(tx, ty, k + 500);
      if (t === T.BUSH) {
        const n = 3 + Math.floor(h(0) * 2);
        for (let k = 0; k < n; k++) {
          const bx = px + 6 + h(k + 1) * 20, by = py + 6 + h(k + 6) * 20, br = 10 + h(k + 11) * 6;
          x.fillStyle = 'rgba(10,25,8,0.55)';
          x.beginPath();
          x.arc(bx + 3, by + 4, br, 0, Math.PI * 2);
          x.fill();
          x.fillStyle = k % 2 ? '#2f5626' : '#355e2a';
          x.beginPath();
          x.arc(bx, by, br, 0, Math.PI * 2);
          x.fill();
          x.fillStyle = '#4a7a36';
          x.beginPath();
          x.arc(bx - br * 0.3, by - br * 0.3, br * 0.55, 0, Math.PI * 2);
          x.fill();
          for (let l = 0; l < 8; l++) {
            const a = h(k * 10 + l + 20) * Math.PI * 2, rr = h(k * 10 + l + 40) * br;
            x.fillStyle = l % 3 === 0 ? '#6c9a4a' : '#26491f';
            x.beginPath();
            x.ellipse(bx + Math.cos(a) * rr, by + Math.sin(a) * rr, 3, 1.5, a, 0, Math.PI * 2);
            x.fill();
          }
        }
      } else if (t === T.TALLGRASS) {
        x.lineWidth = 1.5;
        x.lineCap = 'round';
        for (let k = 0; k < 16; k++) {
          const gx = px + h(k) * TILE, gy = py + h(k + 20) * TILE;
          const len = 8 + h(k + 40) * 10;
          const bend = (h(k + 60) - 0.5) * 10;
          x.strokeStyle = h(k + 80) < 0.35 ? '#a8b55e' : h(k + 80) < 0.7 ? '#7f9442' : '#5f7631';
          x.beginPath();
          x.moveTo(gx, gy);
          x.quadraticCurveTo(gx + bend * 0.3, gy - len * 0.6, gx + bend, gy - len);
          x.stroke();
        }
      } else if (t === T.JUNGLE) {
        for (let k = 0; k < 2; k++) {
          const fx = px + 6 + h(k) * 20, fy = py + 6 + h(k + 3) * 20;
          const n = 6 + Math.floor(h(k + 7) * 3);
          for (let l = 0; l < n; l++) {
            const a = (l / n) * Math.PI * 2 + h(k + 9) * 2;
            const len = 12 + h(k * 9 + l + 12) * 8;
            x.fillStyle = l % 2 ? '#284a22' : '#1f3d1b';
            x.beginPath();
            x.ellipse(fx + Math.cos(a) * len * 0.5, fy + Math.sin(a) * len * 0.5, len * 0.55, 3.5, a, 0, Math.PI * 2);
            x.fill();
            x.strokeStyle = 'rgba(120,160,80,0.35)';
            x.lineWidth = 0.8;
            x.beginPath();
            x.moveTo(fx, fy);
            x.lineTo(fx + Math.cos(a) * len, fy + Math.sin(a) * len);
            x.stroke();
          }
        }
        if (h(30) < 0.5) {
          x.fillStyle = '#2c5426';
          x.beginPath();
          x.arc(px + h(31) * 32, py + h(32) * 32, 7 + h(33) * 5, 0, Math.PI * 2);
          x.fill();
        }
      } else if (t === T.FIELD) {
        for (let r = 0; r < 2; r++) {
          for (let k = 0; k < 4; k++) {
            const fx = px + k * 8 + 4 + (h(k + r) - 0.5) * 2, fy = py + r * 16 + 8;
            x.fillStyle = 'rgba(20,30,10,0.4)';
            x.beginPath();
            x.arc(fx + 1.5, fy + 2, 5, 0, Math.PI * 2);
            x.fill();
            x.fillStyle = h(k + r * 5 + 50) < 0.5 ? '#6f9a3a' : '#5c8530';
            x.beginPath();
            x.arc(fx, fy, 5, 0, Math.PI * 2);
            x.fill();
            x.fillStyle = '#93b85a';
            x.beginPath();
            x.arc(fx - 1.5, fy - 1.5, 2, 0, Math.PI * 2);
            x.fill();
          }
        }
      }
    }
    return c;
  }
}

export const FOLIAGE_PAD = 16;
