import type { Game } from '../game/game';
import { currentWeapon } from '../game/player';
import type { GEvent } from '../game/types';
import { VEH } from '../game/vehicles';
import { WEAPONS } from '../game/weapons';
import { MAP, TILE } from '../world/tiles';
import type { Renderer } from './render';

interface Msg {
  text: string;
  tone: 'info' | 'radio' | 'warn' | 'good';
  t: number;
}

const FONT = '"Barlow Condensed", "Bahnschrift", "Arial Narrow", sans-serif';
/** Înlocuiește tastele din mesaje cu butoanele controllerului. */
const PAD_TEXT: [RegExp, string][] = [
  [/W\/S: accelerezi și frânezi, A\/D: direcția\./, 'RT/LT: accelerezi și frânezi, maneta stângă: direcția.'],
  [/Apasă E(?![a-zăîâșț])/g, 'Apasă A'],
  [/apasă E(?![a-zăîâșț])/g, 'apasă A'],
  [/\(C\)/g, '(B)'],
  [/cu F(?![a-zăîâșț])/g, 'cu Y'],
  [/Harta mare: M\./, 'Harta mare: butonul Vizualizare.'],
];

export function padText(t: string): string {
  for (const [re, rep] of PAD_TEXT) t = t.replace(re, rep);
  return t;
}

const TONE: Record<Msg['tone'], string> = { info: '#e8e4d4', radio: '#a9e38a', warn: '#ff8a6a', good: '#ffd56a' };

function rr(x: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, r: number) {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + W, Y, X + W, Y + H, r);
  x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r);
  x.arcTo(X, Y, X + W, Y, r);
  x.closePath();
}

function wrap(x: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (x.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

export class Hud {
  msgs: Msg[] = [];
  toasts: Msg[] = [];
  banner: { title: string; text: string; t: number } | null = null;
  private fog: HTMLCanvasElement;
  private fogT = 0;
  mapOpen = false;
  /** se joacă cu controllerul: texte de ajutor pentru butoane și HUD mai mare */
  padMode = false;

  constructor() {
    this.fog = document.createElement('canvas');
    this.fog.width = MAP / 2;
    this.fog.height = MAP / 2;
  }

  reset() {
    this.msgs = [];
    this.toasts = [];
    this.banner = null;
    this.fogT = 0;
  }

  onEvent(e: GEvent, time: number) {
    if (e.type === 'msg') {
      this.msgs.push({ text: this.padMode ? padText(e.text) : e.text, tone: e.tone, t: time });
      if (this.msgs.length > 4) this.msgs.shift();
    } else if (e.type === 'pickup') {
      this.toasts.push({ text: e.label, tone: 'good', t: time });
      if (this.toasts.length > 4) this.toasts.shift();
    } else if (e.type === 'objective') {
      this.banner = { title: e.done ? 'OBIECTIV ÎNDEPLINIT' : 'OBIECTIV', text: e.text, t: time };
    }
  }

  private updateFog(g: Game) {
    const x = this.fog.getContext('2d')!;
    const n = MAP / 2;
    const img = x.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      img.data[i * 4 + 3] = g.explored[i] ? 0 : 215;
      img.data[i * 4] = 8;
      img.data[i * 4 + 1] = 12;
      img.data[i * 4 + 2] = 10;
    }
    x.putImageData(img, 0, 0);
  }

  draw(g: Game, r: Renderer, mouse: { x: number; y: number }, t: number) {
    const x = r.ctx;
    const W = r.w, H = r.h;
    x.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
    x.textBaseline = 'alphabetic';
    if (g.time - this.fogT > 0.5) {
      this.fogT = g.time;
      this.updateFog(g);
    }
    const p = g.player;
    const ui = Math.max(0.8, Math.min(1.4, (W / 1400) * (this.padMode ? 1.15 : 1)));

    // ---- obiective (stânga sus)
    x.save();
    x.scale(ui, ui);
    const pw = 340;
    let y = 18;
    x.font = `600 13px ${FONT}`;
    const objLines: { text: string; done: boolean; cur: boolean }[] = g.objectives.map((o, i) => ({ text: o.text, done: g.objDone[i], cur: i === g.objIdx }));
    const visible = objLines.filter((o, i) => o.done || o.cur || i <= g.objIdx);
    const ph = 44 + visible.length * 22;
    x.fillStyle = 'rgba(10,14,10,0.62)';
    rr(x, 14, y, pw, ph, 8);
    x.fill();
    x.fillStyle = '#c9b77a';
    x.font = `700 12px ${FONT}`;
    x.fillText(`MISIUNEA ${g.missionIndex + 1}  ·  ${g.mission.name.toUpperCase()}  ·  ${g.diff.name.toUpperCase()}`, 28, y + 22);
    const mm = Math.floor(g.time / 60), ss = Math.floor(g.time % 60);
    x.textAlign = 'right';
    x.fillStyle = '#8a8a7a';
    x.fillText(`${mm}:${ss.toString().padStart(2, '0')}`, 14 + pw - 14, y + 22);
    x.textAlign = 'left';
    y += 40;
    for (const o of visible) {
      x.font = `${o.cur ? 700 : 500} 15px ${FONT}`;
      x.fillStyle = o.done ? '#7b8a6a' : o.cur ? '#f3eed8' : '#b0ab96';
      x.fillText((o.done ? '✓ ' : o.cur ? '▸ ' : '· ') + o.text, 28, y);
      if (o.done) {
        const w = x.measureText('✓ ' + o.text).width;
        x.strokeStyle = 'rgba(123,138,106,0.7)';
        x.beginPath();
        x.moveTo(44, y - 5);
        x.lineTo(28 + w, y - 5);
        x.stroke();
      }
      y += 22;
    }
    x.restore();

    // ---- minimapa (dreapta sus)
    this.drawMinimap(g, r, W - 14 - 190 * ui, 14, 190 * ui, t);

    // ---- nivel de alertă
    const hy = 14 + 190 * ui + 10;
    const hx = W - 14 - 95 * ui;
    for (let i = 0; i < 3; i++) {
      const on = g.heat >= i + 1 - 0.01;
      const cx = hx + (i - 1) * 26 * ui;
      x.save();
      x.translate(cx, hy + 10 * ui);
      x.scale(ui, ui);
      x.fillStyle = on ? (g.alarm ? (Math.sin(t * 10) > 0 ? '#ff3b2a' : '#a01a10') : '#ffb43a') : 'rgba(255,255,255,0.15)';
      x.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr2 = k % 2 ? 4.5 : 10;
        if (k === 0) x.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
        else x.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
      }
      x.closePath();
      x.fill();
      x.restore();
    }
    if (g.alarm) {
      x.textAlign = 'center';
      x.font = `800 ${15 * ui}px ${FONT}`;
      x.fillStyle = Math.sin(t * 8) > 0 ? '#ff4a3a' : '#ffb0a0';
      x.fillText('ALARMĂ', hx, hy + 40 * ui);
      x.textAlign = 'left';
    }

    // ---- viață și ascundere (stânga jos)
    x.save();
    x.translate(18, H - 18);
    x.scale(ui, ui);
    x.fillStyle = 'rgba(10,14,10,0.62)';
    rr(x, 0, -92, 270, 92, 8);
    x.fill();
    const bar = (yy: number, v: number, max: number, col: string, label: string) => {
      x.fillStyle = 'rgba(255,255,255,0.08)';
      rr(x, 46, yy, 206, 12, 4);
      x.fill();
      x.fillStyle = col;
      rr(x, 46, yy, Math.max(0, (206 * v) / max), 12, 4);
      x.fill();
      x.fillStyle = '#d8d4c0';
      x.font = `700 12px ${FONT}`;
      x.fillText(label, 12, yy + 10);
    };
    bar(-80, p.hp, p.maxHp, p.hp < 30 ? (Math.sin(t * 8) > 0 ? '#e0402a' : '#90200f') : '#c9412e', `${Math.ceil(p.hp)}`);
    bar(-60, p.armor, 100, '#4f7fb0', `${Math.ceil(p.armor)}`);
    // ascundere
    const hidden = p.cover;
    const label = p.vehicle ? 'ÎN VEHICUL' : hidden > 0.75 ? 'ASCUNS' : hidden > 0.45 ? 'PE JUMĂTATE ASCUNS' : 'VIZIBIL';
    const col = p.vehicle ? '#c9b77a' : hidden > 0.75 ? '#8fe07a' : hidden > 0.45 ? '#e0d27a' : '#e08a6a';
    x.font = `700 13px ${FONT}`;
    x.fillStyle = col;
    x.fillText((p.crouch ? '◣ GHEMUIT  ·  ' : p.sprinting ? '» SPRINT  ·  ' : '') + label, 12, -18);
    // ochiul
    x.save();
    x.translate(238, -22);
    x.strokeStyle = col;
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(-12, 0);
    x.quadraticCurveTo(0, -10, 12, 0);
    x.quadraticCurveTo(0, 10, -12, 0);
    x.stroke();
    x.fillStyle = col;
    x.globalAlpha = 1 - hidden;
    x.beginPath();
    x.arc(0, 0, 4, 0, Math.PI * 2);
    x.fill();
    x.restore();
    x.restore();

    // ---- armă și muniție (dreapta jos)
    x.save();
    x.translate(W - 18, H - 18);
    x.scale(ui, ui);
    x.fillStyle = 'rgba(10,14,10,0.62)';
    rr(x, -300, -122, 300, 122, 8);
    x.fill();
    x.textAlign = 'right';
    if (p.vehicle) {
      x.fillStyle = '#f3eed8';
      x.font = `700 22px ${FONT}`;
      x.fillText(VEH[p.vehicle.kind].name.toUpperCase(), -16, -78);
      x.font = `600 14px ${FONT}`;
      x.fillStyle = '#b0ab96';
      x.fillText(`Viteză ${Math.round(Math.abs(p.vehicle.speed) * 0.36)} km/h`, -16, -54);
      const hp = p.vehicle.hp / p.vehicle.maxHp;
      x.fillStyle = 'rgba(255,255,255,0.1)';
      x.fillRect(-196, -42, 180, 8);
      x.fillStyle = hp > 0.5 ? '#8fbf5a' : hp > 0.25 ? '#d8b040' : '#d0402a';
      x.fillRect(-196, -42, 180 * Math.max(0, hp), 8);
      x.fillStyle = '#8a8a7a';
      x.font = `500 12px ${FONT}`;
      x.fillText(
        this.padMode
          ? (p.vehicle.kind === 'jeep' ? 'RT accel. · LT frână · RB mitraliera · B frâna de mână · A cobori' : 'RT accelerezi · LT frânezi · B frâna de mână · A cobori')
          : p.vehicle.kind === 'jeep' ? 'Clic: mitraliera montată · Spațiu: frână · E: cobori' : 'Spațiu: frână · E: cobori',
        -16,
        -16,
      );
    } else {
      const w = currentWeapon(p);
      const def = WEAPONS[w];
      x.fillStyle = '#f3eed8';
      x.font = `700 20px ${FONT}`;
      x.fillText(def.name.toUpperCase(), -16, -78);
      if (def.ammo) {
        const mag = p.mags[w] ?? 0;
        x.font = `800 34px ${FONT}`;
        x.fillStyle = mag === 0 ? '#e0604a' : '#f3eed8';
        const reserve = `/ ${p.ammo[def.ammo]}`;
        x.font = `600 18px ${FONT}`;
        const rw = x.measureText(reserve).width;
        x.fillStyle = '#b0ab96';
        x.fillText(reserve, -16, -40);
        x.font = `800 34px ${FONT}`;
        x.fillStyle = mag === 0 ? '#e0604a' : '#f3eed8';
        x.fillText(`${mag}`, -22 - rw, -40);
      } else {
        x.font = `600 16px ${FONT}`;
        x.fillStyle = '#b0ab96';
        x.fillText('Atac din spate = eliminare tăcută', -16, -44);
      }
      if (p.reloadT > 0) {
        x.font = `700 13px ${FONT}`;
        x.fillStyle = '#ffd56a';
        x.textAlign = 'left';
        x.fillText('REÎNCARC...', -284, -44);
        x.textAlign = 'right';
      }
      // sloturi
      x.textAlign = 'left';
      const slots: [string, string | null, boolean][] = [
        ['1', 'Cuțit', p.slot === 'melee'],
        ['2', p.side ? WEAPONS[p.side].name : null, p.slot === 'side'],
        ['3', p.main ? WEAPONS[p.main].name : null, p.slot === 'main'],
      ];
      let sx = -284;
      x.font = `600 12px ${FONT}`;
      for (const [k, n, on] of slots) {
        if (!n) continue;
        const txt = `${k} ${n.split(' ')[0]}`;
        const tw = x.measureText(txt).width + 12;
        x.fillStyle = on ? 'rgba(201,183,122,0.9)' : 'rgba(255,255,255,0.1)';
        rr(x, sx, -26, tw, 18, 4);
        x.fill();
        x.fillStyle = on ? '#14160f' : '#c9c4ae';
        x.fillText(txt, sx + 6, -13);
        sx += tw + 5;
      }
      x.textAlign = 'right';
      x.fillStyle = '#c9c4ae';
      x.font = `600 13px ${FONT}`;
      x.fillText(this.padMode ? `RB grenade ${p.grenades}   ▲ truse ${p.medkits}${p.charges ? `   explozivi ${p.charges}` : ''}` : `G grenade ${p.grenades}   H truse ${p.medkits}${p.charges ? `   explozivi ${p.charges}` : ''}`, -16, -104);
    }
    x.restore();
    x.textAlign = 'left';

    // ---- prompt de interacțiune
    if (g.prompt && !p.dead) {
      x.font = `700 ${17 * ui}px ${FONT}`;
      const txt = g.prompt;
      const tw = x.measureText(txt).width;
      const bx = W / 2 - (tw + 54 * ui) / 2, by = H - 120 * ui;
      x.fillStyle = 'rgba(10,14,10,0.72)';
      rr(x, bx, by, tw + 54 * ui, 34 * ui, 6);
      x.fill();
      x.fillStyle = this.padMode ? '#5fb83a' : '#c9b77a';
      rr(x, bx + 6 * ui, by + 6 * ui, 22 * ui, 22 * ui, this.padMode ? 11 * ui : 4);
      x.fill();
      x.fillStyle = '#14160f';
      x.textAlign = 'center';
      x.fillText(this.padMode ? 'A' : 'E', bx + 17 * ui, by + 23 * ui);
      x.textAlign = 'left';
      x.fillStyle = '#f3eed8';
      x.fillText(txt, bx + 38 * ui, by + 23 * ui);
    }

    // ---- mesaje
    x.font = `600 ${16 * ui}px ${FONT}`;
    let my = 96 * ui;
    for (const m of this.msgs) {
      const age = g.time - m.t;
      const life = m.tone === 'radio' ? 11 : 6;
      if (age > life) continue;
      const a = Math.min(1, (life - age) / 1, age * 4);
      const lines = wrap(x, m.text, Math.min(620, W * 0.5));
      const bw = Math.max(...lines.map((l) => x.measureText(l).width)) + 30;
      const bh = lines.length * 21 * ui + 14;
      x.globalAlpha = a;
      x.fillStyle = 'rgba(10,14,10,0.7)';
      rr(x, W / 2 - bw / 2, my, bw, bh, 6);
      x.fill();
      x.fillStyle = TONE[m.tone];
      x.fillRect(W / 2 - bw / 2, my + 6, 3, bh - 12);
      x.textAlign = 'center';
      lines.forEach((l, i) => x.fillText(l, W / 2, my + 21 * ui + i * 21 * ui));
      x.textAlign = 'left';
      x.globalAlpha = 1;
      my += bh + 6;
    }
    // ---- pickup-uri (dreapta, deasupra armei)
    let ty = H - 150 * ui;
    x.textAlign = 'right';
    x.font = `700 ${15 * ui}px ${FONT}`;
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const m = this.toasts[i];
      const age = g.time - m.t;
      if (age > 3) continue;
      x.globalAlpha = Math.min(1, 3 - age);
      x.fillStyle = '#ffd56a';
      x.fillText('+ ' + m.text, W - 24, ty);
      ty -= 22 * ui;
    }
    x.globalAlpha = 1;
    x.textAlign = 'left';

    // ---- banner obiectiv
    if (this.banner) {
      const age = g.time - this.banner.t;
      if (age < 4) {
        const a = Math.min(1, age * 3, (4 - age) * 1.5);
        x.globalAlpha = a;
        x.textAlign = 'center';
        x.font = `800 ${14 * ui}px ${FONT}`;
        x.fillStyle = this.banner.title.includes('ÎNDEPLINIT') ? '#8fe07a' : '#c9b77a';
        x.fillText(this.banner.title, W / 2, H * 0.3);
        x.font = `700 ${28 * ui}px ${FONT}`;
        x.fillStyle = '#f3eed8';
        x.fillText(this.banner.text, W / 2, H * 0.3 + 34 * ui);
        x.textAlign = 'left';
        x.globalAlpha = 1;
      }
    }

    // ---- săgeata spre obiectiv
    const tg = g.objectiveTargets();
    if (tg.length && !p.dead) {
      const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
      let best = tg[0], bd = Infinity;
      for (const o of tg) {
        const d = Math.hypot(o.x - px, o.y - py);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      const s = r.worldToScreen(best.x, best.y);
      const off = s.x < 30 || s.y < 30 || s.x > W - 30 || s.y > H - 30;
      if (off) {
        const a = Math.atan2(s.y - H / 2, s.x - W / 2);
        const R = Math.min(W, H) * 0.42;
        const ax = W / 2 + Math.cos(a) * R, ay = H / 2 + Math.sin(a) * R;
        x.save();
        x.translate(ax, ay);
        x.rotate(a);
        x.fillStyle = 'rgba(255,210,60,0.9)';
        x.beginPath();
        x.moveTo(14, 0);
        x.lineTo(-8, -10);
        x.lineTo(-3, 0);
        x.lineTo(-8, 10);
        x.closePath();
        x.fill();
        x.restore();
        x.font = `700 ${13 * ui}px ${FONT}`;
        x.textAlign = 'center';
        x.fillStyle = '#ffd56a';
        x.fillText(`${Math.round(bd / TILE)} m`, ax - Math.cos(a) * 26, ay - Math.sin(a) * 26 + 4);
        x.textAlign = 'left';
      }
    }

    // ---- ținta
    if (!p.dead && !this.mapOpen) this.crosshair(x, g, mouse);
    if (this.mapOpen) this.drawBigMap(g, r, t);
  }

  private crosshair(x: CanvasRenderingContext2D, g: Game, m: { x: number; y: number }) {
    const p = g.player;
    const w = currentWeapon(p);
    const def = WEAPONS[p.vehicle ? 'mounted' : w];
    const moveF = p.sprinting ? 2.2 : p.moving > 0.2 ? 1.4 : 1;
    const spread = def.spread * (p.crouch ? 0.65 : 1) * moveF + p.recoil;
    const d = Math.hypot(m.x - (g.player.x - 0), m.y - 0);
    void d;
    const gap = 5 + spread * 160;
    x.strokeStyle = 'rgba(0,0,0,0.6)';
    x.lineWidth = 4;
    const tick = () => {
      x.beginPath();
      x.moveTo(m.x - gap - 8, m.y);
      x.lineTo(m.x - gap, m.y);
      x.moveTo(m.x + gap, m.y);
      x.lineTo(m.x + gap + 8, m.y);
      x.moveTo(m.x, m.y - gap - 8);
      x.lineTo(m.x, m.y - gap);
      x.moveTo(m.x, m.y + gap);
      x.lineTo(m.x, m.y + gap + 8);
      x.stroke();
    };
    tick();
    x.strokeStyle = w === 'knife' && !p.vehicle ? '#c9b77a' : '#f3eed8';
    x.lineWidth = 2;
    tick();
    x.fillStyle = '#ff5a40';
    x.fillRect(m.x - 1, m.y - 1, 2, 2);
    if (p.reloadT > 0 && !p.vehicle) {
      const tot = def.reload;
      x.strokeStyle = '#ffd56a';
      x.lineWidth = 3;
      x.beginPath();
      x.arc(m.x, m.y, gap + 14, -Math.PI / 2, -Math.PI / 2 + (1 - p.reloadT / tot) * Math.PI * 2);
      x.stroke();
    }
  }

  private drawMinimap(g: Game, r: Renderer, X: number, Y: number, S: number, t: number) {
    const x = r.ctx;
    const p = g.player;
    const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
    const span = 2600;
    const k = S / span;
    x.save();
    x.beginPath();
    x.arc(X + S / 2, Y + S / 2, S / 2, 0, Math.PI * 2);
    x.fillStyle = '#0d2b33';
    x.fill();
    x.clip();
    const sx = (px - span / 2) / TILE, sy = (py - span / 2) / TILE;
    x.imageSmoothingEnabled = false;
    x.globalAlpha = 0.95;
    x.drawImage(r.terrain.minimap, sx, sy, span / TILE, span / TILE, X, Y, S, S);
    x.drawImage(this.fog, sx / 2, sy / 2, span / TILE / 2, span / TILE / 2, X, Y, S, S);
    x.globalAlpha = 1;
    x.imageSmoothingEnabled = true;
    const toM = (wx: number, wy: number) => ({ x: X + S / 2 + (wx - px) * k, y: Y + S / 2 + (wy - py) * k });
    // vehicule
    for (const v of g.vehicles) {
      if (v.dead) continue;
      const m = toM(v.x, v.y);
      x.fillStyle = v.enemyOwned ? '#e08a6a' : '#e8e4d4';
      x.fillRect(m.x - 2.5, m.y - 2.5, 5, 5);
    }
    // inamici: doar cei apropiați și cei alertați
    for (const e of g.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - px, e.y - py);
      const alert = e.state === 'combat' || e.state === 'alarm' || e.state === 'search';
      if (d > 750 && !alert) continue;
      const m = toM(e.x, e.y);
      x.fillStyle = e.state === 'combat' || e.state === 'alarm' ? '#ff3b2a' : alert ? '#ffc63a' : 'rgba(240,240,230,0.85)';
      x.beginPath();
      x.arc(m.x, m.y, 2.6, 0, Math.PI * 2);
      x.fill();
    }
    for (const a of g.allies) {
      if (a.state === 'dead' || a.state === 'safe') continue;
      const m = toM(a.x, a.y);
      x.fillStyle = '#7dff8a';
      x.beginPath();
      x.arc(m.x, m.y, 2.6, 0, Math.PI * 2);
      x.fill();
    }
    x.restore();
    // ținte
    for (const o of g.objectiveTargets()) {
      let m = toM(o.x, o.y);
      const dx = m.x - (X + S / 2), dy = m.y - (Y + S / 2);
      const d = Math.hypot(dx, dy);
      if (d > S / 2 - 6) m = { x: X + S / 2 + (dx / d) * (S / 2 - 6), y: Y + S / 2 + (dy / d) * (S / 2 - 6) };
      x.fillStyle = Math.sin(t * 6) > -0.3 ? '#ffd23a' : '#8a6a10';
      x.beginPath();
      x.moveTo(m.x, m.y - 6);
      x.lineTo(m.x + 5, m.y);
      x.lineTo(m.x, m.y + 6);
      x.lineTo(m.x - 5, m.y);
      x.closePath();
      x.fill();
    }
    // eroul
    x.save();
    x.translate(X + S / 2, Y + S / 2);
    x.rotate(p.vehicle ? p.vehicle.angle : p.angle);
    x.fillStyle = '#ffffff';
    x.beginPath();
    x.moveTo(7, 0);
    x.lineTo(-5, -5);
    x.lineTo(-2, 0);
    x.lineTo(-5, 5);
    x.closePath();
    x.fill();
    x.restore();
    x.strokeStyle = 'rgba(201,183,122,0.7)';
    x.lineWidth = 2;
    x.beginPath();
    x.arc(X + S / 2, Y + S / 2, S / 2, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = '#c9b77a';
    x.font = `700 11px ${FONT}`;
    x.textAlign = 'center';
    x.fillText('N', X + S / 2, Y + 12);
    x.textAlign = 'left';
  }

  private drawBigMap(g: Game, r: Renderer, t: number) {
    const x = r.ctx;
    const W = r.w, H = r.h;
    x.fillStyle = 'rgba(5,8,6,0.82)';
    x.fillRect(0, 0, W, H);
    const S = Math.min(W, H) * 0.86;
    const X = (W - S) / 2, Y = (H - S) / 2 + 10;
    x.imageSmoothingEnabled = false;
    x.drawImage(r.terrain.minimap, X, Y, S, S);
    x.drawImage(this.fog, X, Y, S, S);
    x.imageSmoothingEnabled = true;
    x.strokeStyle = '#c9b77a';
    x.lineWidth = 2;
    x.strokeRect(X, Y, S, S);
    const k = S / (MAP * TILE);
    x.textAlign = 'center';
    x.font = `700 13px ${FONT}`;
    for (const poi of Object.values(g.world.pois)) {
      const i = Math.floor(poi.y / TILE / 2) * (MAP / 2) + Math.floor(poi.x / TILE / 2);
      if (!g.explored[i] && !poi.id.startsWith('cp')) {
        x.fillStyle = 'rgba(200,190,150,0.45)';
      } else x.fillStyle = '#f3eed8';
      if (poi.id.startsWith('cp')) continue;
      x.fillText(poi.name, X + poi.x * k, Y + poi.y * k - 10);
    }
    for (const o of g.objectiveTargets()) {
      x.fillStyle = Math.sin(t * 6) > -0.3 ? '#ffd23a' : '#8a6a10';
      x.beginPath();
      x.arc(X + o.x * k, Y + o.y * k, 6, 0, Math.PI * 2);
      x.fill();
    }
    const p = g.player;
    const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
    x.save();
    x.translate(X + px * k, Y + py * k);
    x.rotate(p.vehicle ? p.vehicle.angle : p.angle);
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(9, 0);
    x.lineTo(-6, -6);
    x.lineTo(-2, 0);
    x.lineTo(-6, 6);
    x.closePath();
    x.fill();
    x.restore();
    x.font = `700 22px ${FONT}`;
    x.fillStyle = '#c9b77a';
    x.fillText('VALEA TĂCERII', W / 2, Y - 14);
    x.font = `500 13px ${FONT}`;
    x.fillStyle = '#b0ab96';
    x.fillText('M: închide harta', W / 2, Y + S + 20);
    x.textAlign = 'left';
  }
}
