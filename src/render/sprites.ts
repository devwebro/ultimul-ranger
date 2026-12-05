import type { Ally, Enemy, Pickup, Prop, Vehicle } from '../game/types';
import { VEH } from '../game/vehicles';
import { WEAPONS, type WeaponId } from '../game/weapons';

type Ctx = CanvasRenderingContext2D;

export interface Look {
  shirt: string;
  vest: string;
  skin: string;
  head: string;
  headR: number;
  hat: 'boonie' | 'helmet' | 'beret' | 'cap' | 'hood' | 'none' | 'bandana';
  bulky?: boolean;
}

export const LOOKS: Record<string, Look> = {
  player: { shirt: '#3f4b2a', vest: '#7b6c45', skin: '#c49a72', head: '#4a5a30', headR: 7.5, hat: 'boonie' },
  soldier: { shirt: '#4b5560', vest: '#2f353b', skin: '#b78b66', head: '#565c50', headR: 6.8, hat: 'helmet' },
  gunner: { shirt: '#454e58', vest: '#23282c', skin: '#a77e5c', head: '#4a5046', headR: 7, hat: 'helmet', bulky: true },
  sniper: { shirt: '#3f4a33', vest: '#2e3826', skin: '#b08560', head: '#33402a', headR: 7, hat: 'hood' },
  officer: { shirt: '#857452', vest: '#5d5038', skin: '#c29672', head: '#2d2a24', headR: 6.8, hat: 'cap' },
  boss: { shirt: '#24252b', vest: '#141418', skin: '#c49a72', head: '#7d1717', headR: 7.2, hat: 'beret', bulky: true },
  ally: { shirt: '#c9c0a8', vest: '#a59c84', skin: '#c49a72', head: '#3a2c20', headR: 6.5, hat: 'none' },
};

function weaponShape(x: Ctx, w: WeaponId, recoil: number) {
  const def = WEAPONS[w];
  const len = def.len;
  const back = -recoil * 4;
  x.fillStyle = '#1c1d1f';
  if (w === 'knife') {
    x.fillStyle = '#c9ccd0';
    x.fillRect(10, 5, 9, 2);
    x.fillStyle = '#3a2a1a';
    x.fillRect(6, 4.5, 5, 3);
    return;
  }
  if (w === 'bow') {
    x.strokeStyle = '#5a3d1e';
    x.lineWidth = 2.5;
    x.beginPath();
    x.arc(8, 0, 13, -1.25, 1.25);
    x.stroke();
    x.strokeStyle = '#d8d2c0';
    x.lineWidth = 0.8;
    x.beginPath();
    x.moveTo(8 + Math.cos(-1.25) * 13, Math.sin(-1.25) * 13);
    x.lineTo(4 + back * 2, 0);
    x.lineTo(8 + Math.cos(1.25) * 13, Math.sin(1.25) * 13);
    x.stroke();
    x.strokeStyle = '#a58a5e';
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(4, 0);
    x.lineTo(24, 0);
    x.stroke();
    return;
  }
  if (w === 'rpg') {
    x.fillStyle = '#3d4a2a';
    x.fillRect(back - 6, -3.5, len, 7);
    x.fillStyle = '#5b6b3c';
    x.fillRect(back + len - 12, -4.5, 8, 9);
    x.fillStyle = '#222';
    x.fillRect(back + 4, 3, 4, 5);
    return;
  }
  const w2 = w === 'lmg' ? 4.5 : w === 'shotgun' ? 3.6 : w === 'pistol' || w === 'pistol_s' ? 3 : 3.4;
  x.fillRect(back + 4, -w2 / 2, len, w2);
  if (w === 'pistol_s') {
    x.fillStyle = '#2b2c2e';
    x.fillRect(back + 4 + len - 1, -2, 8, 4);
  }
  if (w === 'sniper') {
    x.fillStyle = '#0f1011';
    x.fillRect(back + 10, -2.8, 10, 5.6);
  }
  if (w === 'rifle' || w === 'smg' || w === 'lmg') {
    x.fillStyle = '#2a2b2d';
    x.fillRect(back + 10, w2 / 2, 4, w === 'lmg' ? 7 : 5);
  }
  if (w === 'shotgun' || w === 'rifle' || w === 'sniper') {
    x.fillStyle = '#4a3420';
    x.fillRect(back, -2, 7, 4);
  }
}

/** Om văzut de sus. Unghiul 0 = privește spre dreapta. */
export function drawHuman(
  x: Ctx,
  px: number,
  py: number,
  angle: number,
  look: Look,
  weapon: WeaponId | null,
  walk: number,
  moving: number,
  opts: { crouch?: boolean; recoil?: number; hit?: boolean; tied?: boolean; melee?: number } = {},
) {
  x.save();
  x.translate(px, py);
  // umbra
  x.fillStyle = 'rgba(0,0,0,0.28)';
  x.beginPath();
  x.ellipse(3, 4, 14, 12, 0, 0, Math.PI * 2);
  x.fill();
  x.rotate(angle);
  const s = (opts.crouch ? 0.88 : 1) * 1.18;
  x.scale(s, s);
  const sw = Math.sin(walk) * Math.min(1, moving) * 6;
  // picioare
  x.fillStyle = '#26282a';
  x.beginPath();
  x.ellipse(sw, -5, 5, 3.2, 0, 0, Math.PI * 2);
  x.ellipse(-sw, 5, 5, 3.2, 0, 0, Math.PI * 2);
  x.fill();
  // corp
  const bw = look.bulky ? 12 : 10.5;
  x.fillStyle = look.shirt;
  x.beginPath();
  x.ellipse(-1, 0, 7, bw, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = look.vest;
  x.beginPath();
  x.ellipse(-1, 0, 5.2, bw - 2.5, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = 'rgba(0,0,0,0.18)';
  x.fillRect(-5, -bw + 4, 3, bw * 2 - 8);
  // brațe și armă
  if (opts.tied) {
    x.fillStyle = look.skin;
    x.beginPath();
    x.arc(-7, -4, 2.6, 0, Math.PI * 2);
    x.arc(-7, 4, 2.6, 0, Math.PI * 2);
    x.fill();
  } else {
    const rec = opts.recoil ?? 0;
    const two = weapon && weapon !== 'knife' && weapon !== 'pistol' && weapon !== 'pistol_s';
    const melee = opts.melee ?? 0;
    x.strokeStyle = look.shirt;
    x.lineWidth = 4.2;
    x.lineCap = 'round';
    x.beginPath();
    if (two) {
      x.moveTo(0, -bw + 2);
      x.lineTo(10 - rec * 3, -2);
      x.moveTo(0, bw - 2);
      x.lineTo(18 - rec * 3, 1);
    } else if (weapon === 'knife' || !weapon) {
      x.moveTo(0, -bw + 2);
      x.lineTo(5, -bw + 1);
      x.moveTo(0, bw - 2);
      x.lineTo(9 + melee * 10, 5 - melee * 4);
    } else {
      x.moveTo(0, -bw + 2);
      x.lineTo(12 - rec * 3, -1);
      x.moveTo(0, bw - 2);
      x.lineTo(12 - rec * 3, 1);
    }
    x.stroke();
    x.fillStyle = look.skin;
    x.beginPath();
    if (two) {
      x.arc(10 - rec * 3, -2, 2.4, 0, Math.PI * 2);
      x.arc(18 - rec * 3, 1, 2.4, 0, Math.PI * 2);
    } else if (weapon === 'knife' || !weapon) {
      x.arc(5, -bw + 1, 2.4, 0, Math.PI * 2);
      x.arc(9 + melee * 10, 5 - melee * 4, 2.4, 0, Math.PI * 2);
    } else x.arc(12 - rec * 3, 0, 2.6, 0, Math.PI * 2);
    x.fill();
    if (weapon) {
      x.save();
      if (weapon === 'knife') x.translate(melee * 10, -melee * 4);
      else if (!two) x.translate(8, -1.5);
      weaponShape(x, weapon, rec);
      x.restore();
    }
  }
  // cap
  x.fillStyle = look.skin;
  x.beginPath();
  x.arc(1, 0, look.headR * 0.85, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = look.head;
  switch (look.hat) {
    case 'boonie':
      x.beginPath();
      x.arc(0, 0, look.headR + 2.5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = 'rgba(0,0,0,0.25)';
      x.beginPath();
      x.arc(0, 0, look.headR - 0.5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#5c6d3b';
      x.beginPath();
      x.arc(-1, -1, look.headR - 1.5, 0, Math.PI * 2);
      x.fill();
      break;
    case 'helmet':
      x.beginPath();
      x.arc(-0.5, 0, look.headR, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,0.12)';
      x.beginPath();
      x.arc(-2, -2, look.headR * 0.5, 0, Math.PI * 2);
      x.fill();
      break;
    case 'beret':
      x.beginPath();
      x.ellipse(-1.5, -1, look.headR, look.headR * 0.85, 0.3, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#d4af37';
      x.beginPath();
      x.arc(-2, -4, 1.6, 0, Math.PI * 2);
      x.fill();
      break;
    case 'cap':
      x.beginPath();
      x.arc(-0.5, 0, look.headR, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#1a1814';
      x.fillRect(look.headR - 3, -4, 5, 8);
      x.fillStyle = '#c9a040';
      x.fillRect(look.headR - 4, -1, 2, 2);
      break;
    case 'hood':
      x.beginPath();
      x.arc(-1.5, 0, look.headR + 1, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = 'rgba(80,100,60,0.6)';
      for (let i = 0; i < 6; i++) {
        x.beginPath();
        x.arc(-3 + Math.cos(i) * 4, Math.sin(i * 1.7) * 4, 2, 0, Math.PI * 2);
        x.fill();
      }
      break;
    case 'none':
      x.beginPath();
      x.arc(-1.5, 0, look.headR * 0.8, Math.PI * 0.5, Math.PI * 1.5);
      x.fill();
      break;
  }
  if (opts.hit) {
    x.fillStyle = 'rgba(255,60,40,0.45)';
    x.beginPath();
    x.arc(0, 0, 12, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
}

export function drawDog(x: Ctx, px: number, py: number, angle: number, walk: number, moving: number, hit: boolean) {
  x.save();
  x.translate(px, py);
  x.fillStyle = 'rgba(0,0,0,0.25)';
  x.beginPath();
  x.ellipse(3, 4, 15, 8, angle, 0, Math.PI * 2);
  x.fill();
  x.rotate(angle);
  x.scale(1.15, 1.15);
  const sw = Math.sin(walk * 1.4) * Math.min(1, moving) * 4;
  x.fillStyle = '#2a2018';
  for (const [lx, ly, s] of [[8, -5, 1], [8, 5, -1], [-8, -5, -1], [-8, 5, 1]] as const) {
    x.beginPath();
    x.ellipse(lx + sw * s, ly, 3.5, 2, 0, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#6b4a2a';
  x.beginPath();
  x.ellipse(0, 0, 13, 6.5, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#2b211a';
  x.beginPath();
  x.ellipse(-2, 0, 9, 4.5, 0, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#4e361e';
  x.lineWidth = 3;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(-12, 0);
  x.quadraticCurveTo(-18, Math.sin(walk * 2) * 4, -20, Math.sin(walk * 2) * 6);
  x.stroke();
  x.fillStyle = '#6b4a2a';
  x.beginPath();
  x.ellipse(14, 0, 5.5, 4.5, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#2b211a';
  x.beginPath();
  x.ellipse(19, 0, 3.5, 2.6, 0, 0, Math.PI * 2);
  x.fill();
  x.beginPath();
  x.moveTo(12, -3);
  x.lineTo(10, -7);
  x.lineTo(14, -4);
  x.moveTo(12, 3);
  x.lineTo(10, 7);
  x.lineTo(14, 4);
  x.fill();
  if (hit) {
    x.fillStyle = 'rgba(255,60,40,0.45)';
    x.beginPath();
    x.ellipse(0, 0, 16, 9, 0, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
}

export function drawBody(x: Ctx, px: number, py: number, angle: number, look: Look | null, dog: boolean) {
  x.save();
  x.translate(px, py);
  x.rotate(angle);
  x.scale(1.15, 1.15);
  if (dog) {
    x.fillStyle = '#5c3f24';
    x.beginPath();
    x.ellipse(0, 0, 14, 6, 0.2, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#2b211a';
    x.beginPath();
    x.ellipse(13, 3, 5, 4, 0.4, 0, Math.PI * 2);
    x.fill();
    x.restore();
    return;
  }
  const l = look!;
  x.fillStyle = '#26282a';
  x.beginPath();
  x.ellipse(-14, -4, 7, 3.5, 0.15, 0, Math.PI * 2);
  x.ellipse(-14, 4, 7, 3.5, -0.2, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = l.shirt;
  x.beginPath();
  x.ellipse(-2, 0, 9, 10, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = l.vest;
  x.beginPath();
  x.ellipse(-2, 0, 6.5, 7.5, 0, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = l.shirt;
  x.lineWidth = 4;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(0, -8);
  x.lineTo(8, -16);
  x.moveTo(0, 8);
  x.lineTo(10, 13);
  x.stroke();
  x.fillStyle = l.skin;
  x.beginPath();
  x.arc(10, 0, 6, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = l.head;
  x.beginPath();
  x.arc(11, 0, 4.5, 0, Math.PI * 2);
  x.fill();
  x.restore();
}

// ---------- vehicule ----------

function wheel(x: Ctx, wx: number, wy: number, w: number, h: number, ang = 0) {
  x.save();
  x.translate(wx, wy);
  x.rotate(ang);
  x.fillStyle = '#141414';
  x.fillRect(-w / 2, -h / 2, w, h);
  x.fillStyle = '#2c2c2c';
  x.fillRect(-w / 2 + 1, -h / 2 + 1, w - 2, 2);
  x.restore();
}

function rr(x: Ctx, X: number, Y: number, W: number, H: number, r: number) {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.lineTo(X + W - r, Y);
  x.quadraticCurveTo(X + W, Y, X + W, Y + r);
  x.lineTo(X + W, Y + H - r);
  x.quadraticCurveTo(X + W, Y + H, X + W - r, Y + H);
  x.lineTo(X + r, Y + H);
  x.quadraticCurveTo(X, Y + H, X, Y + H - r);
  x.lineTo(X, Y + r);
  x.quadraticCurveTo(X, Y, X + r, Y);
  x.closePath();
}

export function drawVehicle(x: Ctx, v: Vehicle, t: number, night: boolean) {
  const d = VEH[v.kind];
  x.save();
  x.translate(v.x, v.y);
  const wreck = v.dead;
  const body = wreck ? '#2a2725' : v.enemyOwned ? (v.kind === 'truck' ? '#4c5348' : '#4a5248') : v.kind === 'atv' ? '#7a3424' : '#5d6a3c';
  // umbră
  x.save();
  x.rotate(v.angle);
  x.fillStyle = 'rgba(0,0,0,0.35)';
  rr(x, -d.len / 2 + 6, -d.wid / 2 + 7, d.len, d.wid, 6);
  x.fill();
  x.restore();
  x.rotate(v.angle);
  const st = v.steer * 0.45;
  if (v.kind === 'jeep') {
    wheel(x, 15, -14, 11, 5, st);
    wheel(x, 15, 14, 11, 5, st);
    wheel(x, -15, -14, 11, 5);
    wheel(x, -15, 14, 11, 5);
    x.fillStyle = body;
    rr(x, -27, -13, 54, 26, 5);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,0.08)';
    rr(x, 6, -11, 19, 22, 3);
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.3)';
    x.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      x.moveTo(10 + i * 4, -9);
      x.lineTo(10 + i * 4, 9);
      x.stroke();
    }
    x.fillStyle = wreck ? '#111' : '#6d8a9a';
    x.fillRect(3, -11, 3, 22);
    x.fillStyle = wreck ? '#1a1a1a' : '#2b2b26';
    x.fillRect(-14, -10, 8, 8);
    x.fillRect(-14, 2, 8, 8);
    x.fillStyle = '#1a1a1a';
    x.beginPath();
    x.arc(-27, 0, 6, 0, Math.PI * 2);
    x.fill();
    if (!wreck && night) {
      x.fillStyle = '#fff8c8';
      x.fillRect(25, -10, 3, 5);
      x.fillRect(25, 5, 3, 5);
    }
    // mitraliera montată
    x.save();
    x.translate(-8, 0);
    x.rotate(v.turretAngle - v.angle);
    x.fillStyle = '#1c1c1c';
    x.fillRect(-3, -3, 28, 6);
    x.fillStyle = '#333';
    x.fillRect(-6, -5, 9, 10);
    x.restore();
  } else if (v.kind === 'atv') {
    wheel(x, 10, -9, 9, 5, st);
    wheel(x, 10, 9, 9, 5, st);
    wheel(x, -10, -9, 9, 5);
    wheel(x, -10, 9, 9, 5);
    x.fillStyle = body;
    rr(x, -15, -8, 30, 16, 6);
    x.fill();
    x.fillStyle = '#2a2a2a';
    rr(x, -9, -5, 12, 10, 3);
    x.fill();
    x.strokeStyle = '#222';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(8, -9);
    x.lineTo(8, 9);
    x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.15)';
    rr(x, 4, -6, 9, 12, 3);
    x.fill();
  } else if (v.kind === 'truck') {
    for (const wx of [28, -10, -26]) {
      wheel(x, wx, -16, 13, 6, wx > 0 ? st : 0);
      wheel(x, wx, 16, 13, 6, wx > 0 ? st : 0);
    }
    x.fillStyle = body;
    rr(x, 18, -14, 24, 28, 4);
    x.fill();
    x.fillStyle = wreck ? '#111' : '#6d8a9a';
    x.fillRect(32, -12, 4, 24);
    x.fillStyle = wreck ? '#2a2622' : v.tag === 'convoy' ? '#3b4038' : '#7a7050';
    rr(x, -42, -16, 58, 32, 3);
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.28)';
    x.lineWidth = 2;
    for (let i = -36; i < 14; i += 10) {
      x.beginPath();
      x.moveTo(i, -16);
      x.lineTo(i, 16);
      x.stroke();
    }
    if (v.tag === 'convoy' && !wreck) {
      x.fillStyle = 'rgba(200,180,60,0.6)';
      x.fillRect(-40, -3, 54, 6);
    }
    if (v.gunner) {
      x.save();
      x.translate(26, 0);
      x.rotate(v.turretAngle - v.angle);
      x.fillStyle = '#1c1c1c';
      x.fillRect(-3, -3, 26, 6);
      x.restore();
    }
  } else if (v.kind === 'boat') {
    x.fillStyle = wreck ? '#222' : '#5b6670';
    x.beginPath();
    x.moveTo(30, 0);
    x.quadraticCurveTo(18, -13, -26, -12);
    x.lineTo(-28, 12);
    x.quadraticCurveTo(18, 13, 30, 0);
    x.fill();
    x.fillStyle = wreck ? '#1a1a1a' : '#3c454c';
    x.beginPath();
    x.moveTo(22, 0);
    x.quadraticCurveTo(12, -9, -22, -8);
    x.lineTo(-22, 8);
    x.quadraticCurveTo(12, 9, 22, 0);
    x.fill();
    x.fillStyle = '#26292c';
    x.fillRect(-34, -5, 8, 10);
    x.fillStyle = '#6b5a3a';
    x.fillRect(-6, -8, 4, 16);
    x.fillRect(8, -6, 4, 12);
  }
  if (v.hitT > 0) {
    x.fillStyle = 'rgba(255,240,200,0.25)';
    rr(x, -d.len / 2, -d.wid / 2, d.len, d.wid, 6);
    x.fill();
  }
  if (wreck) {
    x.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      x.arc(Math.sin(i * 7.1) * d.len * 0.35, Math.cos(i * 3.7) * d.wid * 0.3, 6, 0, Math.PI * 2);
      x.fill();
    }
  }
  void t;
  x.restore();
}

// ---------- recuzită ----------

export function drawProp(x: Ctx, p: Prop, t: number, alarm: boolean, night: boolean) {
  x.save();
  x.translate(p.x, p.y);
  switch (p.kind) {
    case 'barrel':
      if (!p.alive) break;
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.beginPath();
      x.arc(3, 4, 10, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#8f2f1e';
      x.beginPath();
      x.arc(0, 0, 10, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = '#5c1c10';
      x.lineWidth = 2;
      x.beginPath();
      x.arc(0, 0, 7, 0, Math.PI * 2);
      x.stroke();
      x.fillStyle = '#d9b23a';
      x.beginPath();
      x.arc(3, -3, 2, 0, Math.PI * 2);
      x.fill();
      break;
    case 'fueltank': {
      if (!p.alive) {
        x.fillStyle = '#151311';
        x.beginPath();
        x.arc(0, 0, 38, 0, Math.PI * 2);
        x.fill();
        x.strokeStyle = '#3a2a22';
        x.lineWidth = 5;
        x.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          const r = 30 + Math.sin(i * 3.3) * 8;
          if (i === 0) x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        x.closePath();
        x.stroke();
        break;
      }
      x.fillStyle = 'rgba(0,0,0,0.35)';
      x.beginPath();
      x.arc(10, 12, 40, 0, Math.PI * 2);
      x.fill();
      const g = x.createRadialGradient(-12, -12, 4, 0, 0, 40);
      g.addColorStop(0, '#f2f2ea');
      g.addColorStop(0.7, '#b9bab2');
      g.addColorStop(1, '#85867e');
      x.fillStyle = g;
      x.beginPath();
      x.arc(0, 0, 40, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = 'rgba(60,60,55,0.5)';
      x.lineWidth = 1.5;
      x.beginPath();
      x.arc(0, 0, 30, 0, Math.PI * 2);
      x.stroke();
      x.fillStyle = '#b8362a';
      x.fillRect(-40, -4, 80, 8);
      x.fillStyle = '#5a5a54';
      x.fillRect(-4, -4, 8, 8);
      if (p.planted) {
        x.fillStyle = Math.sin(t * 12) > 0 ? '#ff3020' : '#501010';
        x.beginPath();
        x.arc(28, 18, 4, 0, Math.PI * 2);
        x.fill();
      }
      break;
    }
    case 'crate':
      if (!p.alive) break;
      x.rotate((p.id * 0.7) % 0.5);
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.fillRect(-11, -9, 26, 26);
      x.fillStyle = '#8a6a3e';
      x.fillRect(-13, -13, 26, 26);
      x.strokeStyle = '#5a4224';
      x.lineWidth = 2;
      x.strokeRect(-12, -12, 24, 24);
      x.beginPath();
      x.moveTo(-12, -12);
      x.lineTo(12, 12);
      x.stroke();
      break;
    case 'generator':
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.fillRect(-13, -9, 32, 24);
      if (!p.alive) {
        x.fillStyle = '#1c1b19';
        x.fillRect(-16, -12, 32, 24);
        break;
      }
      x.fillStyle = '#c6a62c';
      x.fillRect(-16, -12, 32, 24);
      x.fillStyle = '#2a2a2a';
      for (let i = 0; i < 4; i++) x.fillRect(-12 + i * 6, -8, 3, 16);
      x.fillStyle = '#1a1a1a';
      x.fillRect(10, -10, 4, 20);
      x.fillStyle = Math.sin(t * 6) > 0 ? '#3f3' : '#141';
      x.beginPath();
      x.arc(12, -7, 1.8, 0, Math.PI * 2);
      x.fill();
      if (p.planted) {
        x.fillStyle = Math.sin(t * 12) > 0 ? '#ff3020' : '#501010';
        x.beginPath();
        x.arc(-10, 10, 3, 0, Math.PI * 2);
        x.fill();
      }
      break;
    case 'antenna':
      if (!p.alive) {
        x.strokeStyle = '#2a2a2a';
        x.lineWidth = 4;
        x.beginPath();
        x.moveTo(-20, -6);
        x.lineTo(70, 30);
        x.stroke();
        x.fillStyle = '#1a1a1a';
        x.fillRect(-20, -20, 40, 40);
        break;
      }
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.beginPath();
      x.moveTo(10, 10);
      x.lineTo(130, 150);
      x.lineTo(150, 130);
      x.closePath();
      x.fill();
      x.strokeStyle = '#9a9a92';
      x.lineWidth = 2;
      x.strokeRect(-18, -18, 36, 36);
      x.strokeRect(-11, -11, 22, 22);
      x.beginPath();
      x.moveTo(-18, -18);
      x.lineTo(18, 18);
      x.moveTo(18, -18);
      x.lineTo(-18, 18);
      x.stroke();
      x.fillStyle = '#ccc';
      x.beginPath();
      x.arc(0, 0, 5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = Math.sin(t * 3) > 0 ? '#ff3a2a' : '#5a1510';
      x.beginPath();
      x.arc(0, 0, 2.5, 0, Math.PI * 2);
      x.fill();
      if (p.planted) {
        x.fillStyle = Math.sin(t * 12) > 0 ? '#ff3020' : '#501010';
        x.beginPath();
        x.arc(14, 14, 4, 0, Math.PI * 2);
        x.fill();
      }
      break;
    case 'siren':
      x.fillStyle = '#333';
      x.beginPath();
      x.arc(0, 0, 4, 0, Math.PI * 2);
      x.fill();
      if (!p.alive) break;
      x.fillStyle = '#777';
      x.beginPath();
      x.moveTo(0, -3);
      x.lineTo(10, -7);
      x.lineTo(10, 7);
      x.lineTo(0, 3);
      x.fill();
      x.fillStyle = alarm && p.powered ? (Math.sin(t * 14) > 0 ? '#ff2a1a' : '#601010') : '#5a1d18';
      x.beginPath();
      x.arc(0, 0, 3, 0, Math.PI * 2);
      x.fill();
      break;
    case 'lamp':
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.beginPath();
      x.arc(4, 5, 5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#2b2b2b';
      x.beginPath();
      x.arc(0, 0, 4, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = p.alive && p.powered && night ? '#fff4c0' : '#555';
      x.beginPath();
      x.arc(0, 0, 2.5, 0, Math.PI * 2);
      x.fill();
      break;
    case 'tower':
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.fillRect(-14, -14, 44, 44);
      x.fillStyle = '#3a2c1c';
      for (const [a, b] of [[-20, -20], [16, -20], [-20, 16], [16, 16]]) x.fillRect(a, b, 5, 5);
      x.fillStyle = '#6e5232';
      x.fillRect(-17, -17, 34, 34);
      x.strokeStyle = 'rgba(40,25,10,0.6)';
      x.lineWidth = 1;
      for (let i = -12; i < 17; i += 6) {
        x.beginPath();
        x.moveTo(i, -17);
        x.lineTo(i, 17);
        x.stroke();
      }
      x.strokeStyle = '#8a7a5a';
      x.lineWidth = 3;
      x.strokeRect(-17, -17, 34, 34);
      break;
    case 'heli': {
      x.rotate(-0.4);
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.beginPath();
      x.ellipse(12, 14, 34, 16, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#4f5a3a';
      x.fillRect(-60, -3, 50, 6);
      x.fillRect(-64, -10, 6, 20);
      x.beginPath();
      x.ellipse(0, 0, 30, 15, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#7da2b0';
      x.beginPath();
      x.ellipse(18, 0, 10, 10, 0, -Math.PI / 2, Math.PI / 2);
      x.fill();
      x.fillStyle = '#222';
      x.fillRect(-20, -18, 30, 3);
      x.fillRect(-20, 15, 30, 3);
      x.save();
      x.rotate(t * 2);
      x.fillStyle = 'rgba(30,30,30,0.85)';
      for (let i = 0; i < 4; i++) {
        x.rotate(Math.PI / 2);
        x.fillRect(0, -2.5, 58, 5);
      }
      x.restore();
      x.fillStyle = '#111';
      x.beginPath();
      x.arc(0, 0, 5, 0, Math.PI * 2);
      x.fill();
      break;
    }
    case 'cage': {
      x.fillStyle = 'rgba(0,0,0,0.25)';
      x.fillRect(-14, -12, 34, 34);
      x.strokeStyle = '#2d2d2b';
      x.lineWidth = 2.5;
      x.strokeRect(-16, -16, 32, 32);
      x.lineWidth = 1.5;
      for (let i = -10; i <= 10; i += 5) {
        x.beginPath();
        x.moveTo(i, -16);
        x.lineTo(i, p.alive ? 16 : -4);
        x.stroke();
      }
      if (!p.alive) {
        x.beginPath();
        x.moveTo(-16, 16);
        x.lineTo(-30, 30);
        x.stroke();
      }
      break;
    }
    case 'sandbag': {
      x.rotate(p.angle);
      for (let i = -2; i <= 2; i++) {
        x.fillStyle = 'rgba(0,0,0,0.25)';
        rr(x, i * 8 - 5, -3, 12, 10, 4);
        x.fill();
        x.fillStyle = i % 2 ? '#a08c62' : '#93805a';
        rr(x, i * 8 - 6, -6, 12, 10, 4);
        x.fill();
        x.fillStyle = i % 2 ? '#8e7c55' : '#a6936a';
        rr(x, i * 8 - 2, 2, 12, 9, 4);
        x.fill();
      }
      break;
    }
    case 'tent':
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.fillRect(-18, -18, 48, 44);
      x.fillStyle = '#6a7046';
      x.fillRect(-24, -20, 48, 40);
      x.fillStyle = '#585e38';
      x.fillRect(-24, 0, 48, 20);
      x.strokeStyle = '#3e4228';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(-24, 0);
      x.lineTo(24, 0);
      x.stroke();
      break;
    case 'campfire':
      x.fillStyle = '#555';
      for (let i = 0; i < 7; i++) {
        x.beginPath();
        x.arc(Math.cos(i) * 10, Math.sin(i) * 10, 3, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = '#2a1a10';
      x.beginPath();
      x.arc(0, 0, 7, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = `rgba(255,${140 + Math.sin(t * 13) * 40},40,0.9)`;
      x.beginPath();
      x.arc(Math.sin(t * 9) * 1.5, 0, 4 + Math.sin(t * 7) * 1.2, 0, Math.PI * 2);
      x.fill();
      break;
    case 'statue':
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.beginPath();
      x.arc(5, 6, 16, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#8a8468';
      x.beginPath();
      x.arc(0, 0, 15, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#6e6950';
      x.fillRect(-8, -3, 5, 3);
      x.fillRect(3, -3, 5, 3);
      x.fillRect(-5, 5, 10, 3);
      x.fillStyle = 'rgba(70,110,50,0.5)';
      x.beginPath();
      x.arc(-6, 8, 5, 0, Math.PI * 2);
      x.fill();
      break;
    case 'radio_table':
      x.fillStyle = 'rgba(0,0,0,0.3)';
      x.fillRect(-10, -8, 26, 20);
      x.fillStyle = '#6a4a2a';
      x.fillRect(-13, -10, 26, 20);
      break;
  }
  x.restore();
}

export function drawPickup(x: Ctx, p: Pickup, t: number) {
  x.save();
  x.translate(p.x, p.y);
  const pulse = 0.5 + Math.sin(t * 3 + p.id) * 0.5;
  if (p.kind === 'item') {
    x.fillStyle = `rgba(255,210,70,${0.18 + pulse * 0.2})`;
    x.beginPath();
    x.arc(0, 0, 20 + pulse * 4, 0, Math.PI * 2);
    x.fill();
  } else if (!p.dropped || p.kind !== 'weapon') {
    x.strokeStyle = `rgba(255,240,190,${0.15 + pulse * 0.25})`;
    x.lineWidth = 1.5;
    x.beginPath();
    x.arc(0, 0, 13, 0, Math.PI * 2);
    x.stroke();
  }
  x.fillStyle = 'rgba(0,0,0,0.3)';
  x.beginPath();
  x.ellipse(2, 3, 9, 6, 0, 0, Math.PI * 2);
  x.fill();
  switch (p.kind) {
    case 'weapon':
      x.rotate((p.id % 7) * 0.9);
      x.translate(-12, 0);
      weaponShape(x, p.weapon!, 0);
      break;
    case 'ammo':
      x.fillStyle = '#3d4a2a';
      x.fillRect(-8, -6, 16, 12);
      x.fillStyle = '#c9a040';
      x.fillRect(-5, -3, 2, 6);
      x.fillRect(-1, -3, 2, 6);
      x.fillRect(3, -3, 2, 6);
      break;
    case 'medkit':
      x.fillStyle = '#eeeae0';
      x.fillRect(-8, -6, 16, 12);
      x.fillStyle = '#c4281c';
      x.fillRect(-1.5, -4.5, 3, 9);
      x.fillRect(-4.5, -1.5, 9, 3);
      break;
    case 'armor':
      x.fillStyle = '#2e3a4a';
      x.beginPath();
      x.moveTo(-8, -8);
      x.lineTo(8, -8);
      x.lineTo(9, 8);
      x.lineTo(-9, 8);
      x.closePath();
      x.fill();
      x.fillStyle = '#46566a';
      x.fillRect(-5, -5, 10, 6);
      break;
    case 'grenade':
      x.fillStyle = '#3f4d2c';
      x.beginPath();
      x.ellipse(0, 0, 6, 7.5, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#888';
      x.fillRect(-1.5, -10, 3, 4);
      break;
    case 'charge':
      x.fillStyle = '#7a6a3a';
      x.fillRect(-8, -5, 16, 10);
      x.fillStyle = '#c33';
      x.fillRect(4, -3, 3, 3);
      break;
    case 'arrow':
      x.rotate((p.id % 5) * 1.3);
      x.strokeStyle = '#a58a5e';
      x.lineWidth = 1.5;
      x.beginPath();
      x.moveTo(-10, 0);
      x.lineTo(10, 0);
      x.stroke();
      x.fillStyle = '#ccc';
      x.beginPath();
      x.moveTo(10, -2.5);
      x.lineTo(14, 0);
      x.lineTo(10, 2.5);
      x.fill();
      break;
    case 'item':
      x.fillStyle = p.item === 'radio' ? '#3a4a3a' : p.item === 'docs' ? '#d9cfa8' : '#5a4a2a';
      x.fillRect(-9, -7, 18, 14);
      x.strokeStyle = '#ffe48a';
      x.lineWidth = 1.5;
      x.strokeRect(-9, -7, 18, 14);
      if (p.item === 'radio') {
        x.strokeStyle = '#222';
        x.beginPath();
        x.moveTo(6, -7);
        x.lineTo(10, -16);
        x.stroke();
      }
      break;
  }
  x.restore();
}

export function lookFor(e: Enemy | Ally | 'player'): Look {
  if (e === 'player') return LOOKS.player;
  if ('kind' in e) return LOOKS[e.kind] ?? LOOKS.soldier;
  return LOOKS.ally;
}
