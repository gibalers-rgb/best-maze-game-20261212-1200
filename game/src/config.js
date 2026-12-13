// Lantern Depths — layout, depth table and per-depth colour themes.
//
// The playfield is a fixed 1280x800 stage: the maze fills the left ~900px,
// and a stone side panel on the right carries the filling minimap, the
// shard sockets, the gate compass and the run counters. Themes shift as
// you descend — mossy shallows, flooded teal, ember vaults, violet dark,
// and the pale heart of the labyrinth.

export const VIEW = {
  w: 1280, h: 800,
  playX: 22, playY: 86, playW: 886, playH: 692,
  panelX: 926, panelW: 332,
};

export const DEPTHS = [
  { w: 15, h: 11, loops: 0.10, wisps: 2, par: 95, name: 'Mossy Shallows',
    theme: { floorA: '#2e3b33', floorB: '#26322b', wall: '#4a5a4c', wallTop: '#67795f', moss: '#7fae5a', water: '#3f7d8c', fog: '#0a120d', accent: '#ffc95e' } },
  { w: 19, h: 13, loops: 0.11, wisps: 2, par: 130, name: 'Flooded Galleries',
    theme: { floorA: '#22383e', floorB: '#1b2f36', wall: '#3c565e', wallTop: '#557985', moss: '#5fae9a', water: '#4fa8c9', fog: '#071318', accent: '#ffd166' } },
  { w: 23, h: 15, loops: 0.12, wisps: 3, par: 175, name: 'Ember Vaults',
    theme: { floorA: '#3d2f28', floorB: '#33261f', wall: '#5e4638', wallTop: '#82614b', moss: '#c98a4b', water: '#7d5a3f', fog: '#160d08', accent: '#ffb347' } },
  { w: 27, h: 17, loops: 0.13, wisps: 3, par: 230, name: 'Violet Dark',
    theme: { floorA: '#2f2a44', floorB: '#262138', wall: '#4a4268', wallTop: '#685c8f', moss: '#9a7fd4', water: '#5a6fc9', fog: '#0d0a1a', accent: '#ffe08a' } },
  { w: 31, h: 21, loops: 0.14, wisps: 4, par: 300, name: 'Heart of the Labyrinth',
    theme: { floorA: '#3a3f4a', floorB: '#2f333e', wall: '#5a6274', wallTop: '#7e8aa3', moss: '#a8c8d8', water: '#6fb7d9', fog: '#0a0d14', accent: '#fff3b0' } },
];

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
