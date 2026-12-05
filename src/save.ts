export interface Best {
  grade: string;
  score: number;
  time: number;
  diff?: string;
}

export interface SaveData {
  unlocked: number;
  best: Record<number, Best>;
  sound: boolean;
  music: boolean;
  cones: boolean;
  difficulty: 'easy' | 'normal' | 'hard';
}

const KEY = 'ultimul-ranger-v1';
const ORDER = ['D', 'C', 'B', 'A', 'S'];

export function loadSave(): SaveData {
  const def: SaveData = { unlocked: 1, best: {}, sound: true, music: true, cones: true, difficulty: 'normal' };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return def;
    return { ...def, ...JSON.parse(raw) };
  } catch {
    return def;
  }
}

export function writeSave(s: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // stocare indisponibilă: ignorăm
  }
}

export function recordResult(s: SaveData, mission: number, b: Best) {
  s.unlocked = Math.max(s.unlocked, mission + 2);
  const prev = s.best[mission];
  if (!prev || ORDER.indexOf(b.grade) > ORDER.indexOf(prev.grade) || (b.grade === prev.grade && b.score > prev.score)) s.best[mission] = b;
  writeSave(s);
}
