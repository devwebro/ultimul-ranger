import './style.css';
import { Sound } from './audio';
import { dist } from './core/math';
import { BTN, PadReader, nextFocus, padToInput, type PadAim } from './gamepad';
import { DIFFICULTY, Game } from './game/game';
import { currentWeapon } from './game/player';
import { MISSIONS, grade } from './game/missions';
import { emptyInput, type GEvent, type Input } from './game/types';
import { WEAPONS } from './game/weapons';
import { Hud } from './render/hud';
import { Renderer } from './render/render';
import { loadSave, recordResult, writeSave } from './save';
import { generateWorld } from './world/gen';

type Mode = 'menu' | 'brief' | 'play' | 'pause' | 'end';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const save = loadSave();
const sound = new Sound();
sound.enabled = save.sound;
sound.musicOn = save.music;

const TOD_NAME = { day: 'Zi', dusk: 'Amurg', night: 'Noapte', dawn: 'Zori' } as const;

let world: ReturnType<typeof generateWorld>;
let game: Game;
let renderer: Renderer;
const hud = new Hud();
let mode: Mode = 'menu';
let missionIdx = 0;
let endT = -1;

// ---------- intrare ----------
const held = new Set<string>();
const pressed = new Set<string>();
const mouse = { x: 0, y: 0, down: false, right: false, clicked: false, wheel: 0 };
const pad = new PadReader();
const padAim: PadAim = { angle: -Math.PI / 2, sprint: false };
let padLookFar = false;
/** punctul țintit cu controllerul, în coordonatele lumii */
let padAimWorld = { x: 0, y: 0 };
let navT = 0;
let padWasConnected = false;
// Edge pe Xbox: controllerul merge la joc, nu la cursorul emulat
if (typeof navigator !== 'undefined' && 'gamepadInputEmulation' in navigator) {
  try {
    (navigator as unknown as { gamepadInputEmulation: string }).gamepadInputEmulation = 'gamepad';
  } catch {
    // nesuportat
  }
}

function usePointer() {
  // pe console, cursorul emulat de controller trimite și el mișcări de mouse
  if (performance.now() - pad.lastAct < 700) return;
  if (pad.active) {
    pad.active = false;
    document.body.classList.remove('pad-nav');
  }
}

window.addEventListener('keydown', (e) => {
  usePointer();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  held.add(e.code);
  if (e.code === 'Escape') {
    if (hud.mapOpen) hud.mapOpen = false;
    else if (mode === 'play') setMode('pause');
    else if (mode === 'pause') setMode('play');
  }
  if (e.code === 'KeyM' && (mode === 'play' || mode === 'pause')) hud.mapOpen = !hud.mapOpen;
  if (e.code === 'KeyV' && mode === 'play') {
    renderer.showCones = !renderer.showCones;
    save.cones = renderer.showCones;
    writeSave(save);
  }
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => {
  held.clear();
  mouse.down = false;
  mouse.right = false;
  if (mode === 'play') setMode('pause');
});
canvas.addEventListener('mousemove', (e) => {
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) usePointer();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
canvas.addEventListener('mousedown', (e) => {
  usePointer();
  sound.init();
  if (e.button === 0) {
    mouse.down = true;
    mouse.clicked = true;
  } else if (e.button === 2) mouse.right = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.down = false;
  else if (e.button === 2) mouse.right = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  mouse.wheel += Math.sign(e.deltaY);
}, { passive: true });
window.addEventListener('resize', () => renderer?.resize());
document.addEventListener('pointerdown', () => sound.init(), { once: false });

function buildInput(): Input {
  const inp = emptyInput();
  const k = (c: string) => held.has(c);
  inp.mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  inp.my = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
  const aim = renderer.screenToWorld(mouse.x, mouse.y);
  inp.aimX = aim.x;
  inp.aimY = aim.y;
  inp.fire = mouse.down && !hud.mapOpen;
  inp.firePressed = mouse.clicked && !hud.mapOpen;
  inp.reload = pressed.has('KeyR');
  inp.interact = pressed.has('KeyE');
  inp.knife = pressed.has('KeyF');
  inp.grenade = pressed.has('KeyG');
  inp.crouch = pressed.has('KeyC') || pressed.has('ControlLeft');
  inp.sprint = k('ShiftLeft') || k('ShiftRight');
  inp.heal = pressed.has('KeyH');
  inp.brake = k('Space');
  if (pressed.has('Digit1')) inp.slot = 'melee';
  if (pressed.has('Digit2')) inp.slot = 'side';
  if (pressed.has('Digit3')) inp.slot = 'main';
  inp.cycle = mouse.wheel;
  return inp;
}

function padTargets(): { x: number; y: number }[] {
  const p = game.player;
  const px = p.vehicle ? p.vehicle.x : p.x, py = p.vehicle ? p.vehicle.y : p.y;
  const out: { x: number; y: number }[] = [];
  for (const e of game.enemies) {
    if (e.dead || (e.vehicle && e.vehicle.kind === 'truck')) continue;
    if (Math.abs(e.x - px) > 900 || Math.abs(e.y - py) > 900) continue;
    if (game.grid.losOpacity(px, py, e.x, e.y) >= 0.6) continue;
    out.push({ x: e.x, y: e.y });
  }
  return out;
}

function buildPadInput(): Input {
  const p = game.player;
  const v = p.vehicle;
  const { input, lookFar } = padToInput(pad, padAim, {
    px: v ? v.x : p.x,
    py: v ? v.y : p.y,
    inVehicle: !!v,
    jeep: !!v && v.kind === 'jeep',
    targets: padTargets(),
    range: WEAPONS[v ? 'mounted' : currentWeapon(p)].range,
  });
  padLookFar = lookFar;
  padAimWorld = { x: input.aimX, y: input.aimY };
  return input;
}

/** Butoane globale ale controllerului: pauză, hartă, conuri. */
function padGlobal() {
  if (!pad.connected) return;
  if (pad.pressed(BTN.MENU)) {
    if (mode === 'play') {
      hud.mapOpen = false;
      setMode('pause');
      return;
    }
    if (mode === 'pause') {
      setMode('play');
      return;
    }
  }
  if (mode === 'play') {
    if (pad.pressed(BTN.VIEW)) hud.mapOpen = !hud.mapOpen;
    if (hud.mapOpen && pad.pressed(BTN.B)) hud.mapOpen = false;
    if (pad.pressed(BTN.DOWN)) {
      renderer.showCones = !renderer.showCones;
      save.cones = renderer.showCones;
      writeSave(save);
    }
  }
}

function currentScreen(): HTMLElement | null {
  if (!$('help').classList.contains('hidden')) return $('help');
  if (mode === 'menu') return $('menu');
  if (mode === 'brief') return $('brief');
  if (mode === 'pause') return $('pause');
  if (mode === 'end') return $('end');
  return null;
}

function focusables(scr: HTMLElement): HTMLElement[] {
  return Array.from(scr.querySelectorAll<HTMLElement>('button, input')).filter((el) => el.offsetParent !== null && !el.classList.contains('locked'));
}

function focusDefault() {
  if (!pad.active) return;
  const scr = currentScreen();
  if (!scr) return;
  document.body.classList.add('pad-nav');
  const pick =
    scr.id === 'help' ? $('b-help-close')
    : scr.id === 'menu' ? scr.querySelector<HTMLElement>('.mcard:not(.locked)')
    : scr.id === 'brief' ? document.getElementById('b-go')
    : scr.id === 'pause' ? $('b-resume')
    : document.getElementById('b-next') ?? document.getElementById('b-retry');
  (pick ?? focusables(scr)[0])?.focus();
}

/** Navigare cu controllerul prin meniuri. */
function padMenu(dt: number) {
  const scr = currentScreen();
  if (!scr || !pad.connected) return;
  if (pad.activity()) document.body.classList.add('pad-nav');
  const items = focusables(scr);
  const active = document.activeElement as HTMLElement | null;
  const inScr = !!active && items.includes(active);
  let dx = (pad.pressed(BTN.RIGHT) ? 1 : 0) - (pad.pressed(BTN.LEFT) ? 1 : 0);
  let dy = (pad.pressed(BTN.DOWN) ? 1 : 0) - (pad.pressed(BTN.UP) ? 1 : 0);
  const [lx, ly] = pad.stick(true);
  navT -= dt;
  if (!dx && !dy && Math.hypot(lx, ly) > 0.6) {
    if (navT <= 0) {
      navT = 0.22;
      if (Math.abs(lx) > Math.abs(ly)) dx = Math.sign(lx);
      else dy = Math.sign(ly);
    }
  } else if (Math.hypot(lx, ly) < 0.3) navT = 0;
  if (dx || dy) {
    if (!inScr) focusDefault();
    else {
      const centers = items.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      const ar = active!.getBoundingClientRect();
      const i = nextFocus(centers, { x: ar.left + ar.width / 2, y: ar.top + ar.height / 2 }, dx, dy);
      if (i >= 0) {
        items[i].focus();
        items[i].scrollIntoView({ block: 'nearest' });
      }
    }
  }
  if (pad.pressed(BTN.A)) {
    sound.init();
    if (inScr) active!.click();
    else focusDefault();
  } else if (pad.pressed(BTN.B)) {
    if (scr.id === 'help') {
      $('help').classList.add('hidden');
      focusDefault();
    } else if (scr.id === 'brief') setMode('menu');
    else if (scr.id === 'pause') setMode('play');
    else if (scr.id === 'end') toMenu();
  }
}

function consumePressed() {
  pressed.clear();
  mouse.clicked = false;
  mouse.wheel = 0;
}

// ---------- ecrane ----------

function setMode(m: Mode) {
  mode = m;
  for (const id of ['menu', 'brief', 'pause', 'end', 'help']) $(id).classList.add('hidden');
  if (m === 'menu') {
    renderMenu();
    $('menu').classList.remove('hidden');
  }
  if (m === 'brief') $('brief').classList.remove('hidden');
  if (m === 'pause') {
    ($<HTMLInputElement>('opt-sound2')).checked = save.sound;
    ($<HTMLInputElement>('opt-music2')).checked = save.music;
    $('pause').classList.remove('hidden');
  }
  if (m === 'end') $('end').classList.remove('hidden');
  document.body.classList.toggle('playing', m === 'play');
  held.clear();
  mouse.down = false;
  if (m !== 'play') sound.setEngine(null, 0, 0);
  if (m === 'play') (document.activeElement as HTMLElement | null)?.blur?.();
  else focusDefault();
}

function renderDiff() {
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#diff button'))) b.classList.toggle('on', b.dataset.v === save.difficulty);
  $('diff-desc').textContent = DIFFICULTY[save.difficulty].desc;
}

function renderMenu() {
  renderDiff();
  const box = $('missions');
  box.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const locked = i + 1 > save.unlocked;
    const best = save.best[i];
    const el = document.createElement('button');
    el.className = 'mcard' + (locked ? ' locked' : '');
    el.innerHTML = `<div class="num">${i + 1}</div>
      <div><div class="name">${m.name}</div><div class="place">${m.place}</div><div class="tod">${TOD_NAME[m.tod]}${m.rain ? ' · ploaie' : ''}</div></div>
      <div class="grade">${locked ? '🔒' : best ? best.grade : ''}${best && !locked && best.diff ? `<span class="gdiff">${best.diff}</span>` : ''}</div>`;
    if (!locked) el.addEventListener('click', () => openBrief(i));
    box.appendChild(el);
  });
}

function openBrief(i: number) {
  sound.init();
  missionIdx = i;
  const m = MISSIONS[i];
  const lo = m.loadout;
  const gear: string[] = [];
  if (lo.side) gear.push(WEAPONS[lo.side].name);
  if (lo.main) gear.push(WEAPONS[lo.main].name);
  if (lo.grenades) gear.push(`${lo.grenades} grenade`);
  if (lo.charges) gear.push(`${lo.charges} încărcături explozive`);
  if (lo.medkits) gear.push(lo.medkits === 1 ? 'o trusă medicală' : `${lo.medkits} truse medicale`);
  if (lo.armor) gear.push('vestă antiglonț');
  $('brief-card').innerHTML = `
    <div class="brief-head"><span class="tag">Misiunea ${i + 1}</span><span class="tod">${TOD_NAME[m.tod]}${m.rain ? ' · ploaie' : ''} · ${DIFFICULTY[save.difficulty].name}</span></div>
    <h2>${m.name}</h2>
    <div class="cols">
      <div>${m.brief.map((p) => `<p>${p}</p>`).join('')}</div>
      <div>
        <h3>Obiective</h3><ol class="obj">${m.objectives.map((o) => `<li>${o.text}</li>`).join('')}</ol>
        <h3>Bonus</h3><ul class="opt">${m.optional.map((o) => `<li>${o.text}</li>`).join('')}</ul>
        <h3>Echipament</h3><p>Cuțit, ${gear.join(', ')}.</p>
      </div>
    </div>
    <div class="row-end">
      <button class="btn ghost" id="b-back">Înapoi</button>
      <button class="btn" id="b-go">Începe misiunea</button>
    </div>`;
  $('b-back').onclick = () => setMode('menu');
  $('b-go').onclick = () => startMission(i);
  setMode('brief');
}

function startMission(i: number) {
  missionIdx = i;
  game = new Game(world, i, (Date.now() & 0xffff) + 1, save.difficulty);
  renderer.setGame(game);
  hud.reset();
  hud.mapOpen = false;
  endT = -1;
  sound.init();
  sound.setAmbience(game.tod, game.rain);
  sound.setAlarm(false);
  setMode('play');
}

function showEnd() {
  const won = game.state === 'won';
  const gr = grade(game);
  if (won) recordResult(save, missionIdx, { grade: gr.letter, score: gr.score, time: Math.round(game.time), diff: game.diff.name });
  const mm = Math.floor(game.time / 60), ss = Math.floor(game.time % 60);
  const acc = game.stats.shots ? Math.round((game.stats.hits / game.stats.shots) * 100) : 0;
  const next = missionIdx + 1 < MISSIONS.length;
  $('end-card').innerHTML = `
    <h2>${won ? 'Misiune îndeplinită' : 'Misiune eșuată'}</h2>
    <div class="grade-big ${won ? '' : 'fail'}">${won ? gr.letter : game.failReason}</div>
    <div class="stats">
      <span>Timp</span><span>${mm}:${ss.toString().padStart(2, '0')}</span>
      <span>Inamici doborâți</span><span>${game.stats.kills}</span>
      <span>Eliminări pe furiș</span><span>${game.stats.stealthKills}</span>
      <span>Precizie</span><span>${acc}%</span>
      <span>Alarme</span><span>${game.stats.alarms}</span>
      <span>Dificultate</span><span>${game.diff.name}</span>
      ${won ? game.optional.map((o) => `<span>${o.text}</span><span class="${o.ok ? 'ok' : 'no'}">${o.ok ? 'reușit' : 'ratat'}</span>`).join('') : ''}
    </div>
    <div class="row-end">
      <button class="btn ghost" id="b-menu">Meniu</button>
      <button class="btn ghost" id="b-retry">Reia</button>
      ${won && next ? '<button class="btn" id="b-next">Misiunea următoare</button>' : ''}
    </div>`;
  $('b-menu').onclick = () => toMenu();
  $('b-retry').onclick = () => startMission(missionIdx);
  if (won && next) $('b-next').onclick = () => openBrief(missionIdx + 1);
  setMode('end');
}

function toMenu() {
  sound.setAlarm(false);
  makeDemo();
  setMode('menu');
}

// ---------- fundalul meniului ----------

const demoPath = ['village_center', 'camp_center', 'ruins', 'depot_center', 'hill_gate', 'helipad', 'beach'];
let demoT = 0;

function makeDemo() {
  game = new Game(world, 1, 7);
  game.godMode = true;
  game.player.x = 40;
  game.player.y = 40;
  game.player.dead = false;
  renderer?.setGame(game);
  demoT = 0;
  sound.setAmbience('dusk', false);
}

function demoTarget(dt: number) {
  demoT += dt * 0.035;
  const n = demoPath.length;
  const i = Math.floor(demoT) % n;
  const f = demoT % 1;
  const a = world.anchors[demoPath[i]], b = world.anchors[demoPath[(i + 1) % n]];
  const s = f * f * (3 - 2 * f);
  return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
}

// ---------- evenimente -> sunet, efecte, HUD ----------

let spottedCd = 0;
function handleEvents(events: GEvent[]) {
  const cx = renderer.cam.x, cy = renderer.cam.y;
  const pan = (x: number) => Math.max(-1, Math.min(1, (x - cx) / 700));
  const vol = (x: number, y: number, r: number) => Math.max(0, 1 - dist(x, y, cx, cy) / r);
  for (const e of events) {
    renderer.fx.handle(e);
    hud.onEvent(e, game.time);
    if (mode !== 'play') continue;
    switch (e.type) {
      case 'shot':
        sound.shot(e.weapon, e.team === 'player' ? 0.9 : vol(e.x, e.y, 1600) * 0.85, pan(e.x));
        break;
      case 'explosion':
        sound.explosion(vol(e.x, e.y, 2600), pan(e.x));
        break;
      case 'hit':
        if (e.player) sound.hit(0.8, true);
        else sound.hit(vol(e.x, e.y, 500) * 0.4, false);
        break;
      case 'impact':
        sound.impact(vol(e.x, e.y, 600), pan(e.x), e.metal);
        break;
      case 'reload':
        sound.reload();
        break;
      case 'empty':
        sound.click();
        break;
      case 'step':
        sound.step(e.water, game.player.crouch);
        break;
      case 'melee':
        sound.swish();
        break;
      case 'pickup':
        sound.pickup();
        break;
      case 'objective':
        sound.objective(e.done);
        break;
      case 'spotted':
        if (spottedCd <= 0) {
          sound.spotted();
          spottedCd = 1.5;
        }
        break;
      case 'bark':
        sound.bark(vol(e.x, e.y, 900), pan(e.x));
        break;
      case 'plant':
        sound.beep();
        break;
      case 'crash':
        sound.crash(vol(e.x, e.y, 900) * e.power);
        break;
      case 'alarm':
        sound.setAlarm(e.on);
        break;
      case 'throw':
        sound.swish();
        break;
    }
  }
}

// ---------- bucla ----------

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

let errors = 0;
function frame(now: number) {
  try {
    step(now);
  } catch (err) {
    if (errors++ < 5) console.error(err);
  }
  requestAnimationFrame(frame);
}

function step(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  spottedCd -= dt;
  // în joc citim controllerul doar în cadrele în care rulează logica, ca să nu pierdem apăsări
  const willStep = acc + dt >= STEP;
  if (mode !== 'play' || willStep) {
    pad.poll();
    if (pad.connected && !padWasConnected) {
      hud.onEvent({ type: 'msg', text: 'Controller conectat. Meniu: pauză, Vizualizare: harta.', tone: 'info' }, game.time);
      $('pad-hint').classList.remove('hidden');
    }
    if (!pad.connected && padWasConnected) {
      $('pad-hint').classList.add('hidden');
      pad.active = false;
      document.body.classList.remove('pad-nav');
    }
    padWasConnected = pad.connected;
    padGlobal();
    if (mode !== 'play') padMenu(dt);
  }
  hud.padMode = pad.active;
  if (mode === 'play' || mode === 'menu' || mode === 'brief' || (mode === 'end' && endT >= 0)) {
    acc += dt;
    let first = true;
    const frameInput = mode === 'play' && !hud.mapOpen && acc >= STEP ? (pad.active && pad.connected ? buildPadInput() : buildInput()) : null;
    while (acc >= STEP) {
      acc -= STEP;
      if (mode === 'play' && !hud.mapOpen && frameInput) {
        const inp = { ...frameInput };
        if (!first) {
          inp.firePressed = false;
          inp.reload = inp.interact = inp.knife = inp.grenade = inp.crouch = inp.heal = false;
          inp.slot = null;
          inp.cycle = 0;
        }
        game.update(STEP, inp);
        first = false;
      } else if (mode !== 'play') {
        game.update(STEP, emptyInput());
      }
      handleEvents(game.drainEvents());
    }
    if (!first) consumePressed();
  }
  if (mode === 'play') {
    if (game.state !== 'playing') {
      if (endT < 0) endT = t;
      if (t - endT > (game.state === 'won' ? 2.2 : 2.6)) showEnd();
    }
    const p = game.player;
    sound.setEngine(p.vehicle ? p.vehicle.kind : null, p.vehicle ? p.vehicle.speed : 0, p.vehicle ? p.vehicle.throttle : 0);
    sound.tick(dt, game.heat);
  } else sound.tick(dt, 0);
  const demo = mode === 'menu' || mode === 'brief' ? demoTarget(dt) : undefined;
  const pointer = pad.active && mode === 'play' ? renderer.worldToScreen(padAimWorld.x, padAimWorld.y) : mouse;
  renderer.updateCamera(dt, pointer, (pad.active ? padLookFar : mouse.right) && mode === 'play', demo);
  renderer.fx.ambient(game, dt, renderer.view);
  renderer.fx.update(dt);
  renderer.draw(t, !!demo);
  if (mode === 'play' || mode === 'pause' || mode === 'end') hud.draw(game, renderer, pointer, t);
}

// ---------- pornire ----------

function bindUi() {
  const sync = () => {
    sound.setEnabled(save.sound);
    sound.setMusic(save.music);
    renderer.showCones = save.cones;
    writeSave(save);
  };
  const s1 = $<HTMLInputElement>('opt-sound'), m1 = $<HTMLInputElement>('opt-music'), c1 = $<HTMLInputElement>('opt-cones');
  s1.checked = save.sound;
  m1.checked = save.music;
  c1.checked = save.cones;
  s1.onchange = () => {
    save.sound = s1.checked;
    sync();
  };
  m1.onchange = () => {
    save.music = m1.checked;
    sync();
  };
  c1.onchange = () => {
    save.cones = c1.checked;
    sync();
  };
  const s2 = $<HTMLInputElement>('opt-sound2'), m2 = $<HTMLInputElement>('opt-music2');
  s2.onchange = () => {
    save.sound = s2.checked;
    s1.checked = s2.checked;
    sync();
  };
  m2.onchange = () => {
    save.music = m2.checked;
    m1.checked = m2.checked;
    sync();
  };
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#diff button'))) {
    b.onclick = () => {
      save.difficulty = b.dataset.v as typeof save.difficulty;
      writeSave(save);
      renderDiff();
    };
  }
  const openHelp = () => {
    $('help').classList.remove('hidden');
    focusDefault();
  };
  $('b-help').onclick = openHelp;
  $('b-help2').onclick = openHelp;
  $('b-help-close').onclick = () => {
    $('help').classList.add('hidden');
    focusDefault();
  };
  $('b-full').onclick = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  $('b-resume').onclick = () => setMode('play');
  $('b-restart').onclick = () => startMission(missionIdx);
  $('b-quit').onclick = () => toMenu();
  sync();
}

function boot() {
  world = generateWorld();
  game = new Game(world, 1, 7);
  renderer = new Renderer(canvas, game);
  makeDemo();
  bindUi();
  $('loading').classList.add('hidden');
  setMode('menu');
  (window as unknown as { __ur: unknown }).__ur = { get game() { return game; }, renderer, startMission, world };
  requestAnimationFrame(frame);
}

setTimeout(boot, 30);
