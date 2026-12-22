/* Icônes d'Électronix : pixel art en trois encres (navy, sal, cr) pour les familles, trait de 2 px pour les commandes. */
window.Icones = (() => {
"use strict";
const INKS = { "#": "#14007F", o: "#FF957F", w: "#FFF9E5" };

const GRIDS = {
  cerveaux: ["..#.#..#.#..", "..#.#..#.#..", ".##########.", "##oooooooo##", ".#o######o#.", "##o#wwww#o##", "##o#wwww#o##", ".#o######o#.", "##oooooooo##", ".##########.", "..#.#..#.#..", "..#.#..#.#.."],
  capteurs: ["############", "#oooooooooo#", "#o###oo###o#", "##www##www##", "##w#w##w#w##", "##www##www##", "#o###oo###o#", "#oooooooooo#", "############", "...#.##.#...", "...#.##.#..."],
  lumiere: ["....####....", "...#oooo#...", "..#owwooo#..", "..#owoooo#..", "..#oooooo#..", "..#oooooo#..", "..#oooooo#..", ".##########.", ".#oooooooo#.", ".##########.", "....#..#....", "....#..#...."],
  boutons: [".....##.....", "....#oo#....", "...#owoo#...", "...#oooo#...", "....#oo#....", ".....##.....", ".....##.....", ".####ww####.", "#wwwwwwwwww#", "#wwwwwwwoow#", "#wwwwwwwwww#", "############"],
  comm: ["#..........#", "#.#......#.#", "#.#.####.#.#", "#.#.#oo#.#.#", "#.#.####.#.#", "#.#..##..#.#", "#....##....#", ".....##.....", "....#ww#....", "....#oo#....", "...#wwww#...", "...######..."],
  base: [".##########.", ".#o#ww#o#o#.", "##o#ww#o#o##", "##o#ww#o#o##", ".#o#ww#o#o#.", ".##########."],
  connect: ["...##..##...", "...##..##...", "...##..##...", ".##########.", ".#oooooooo#.", ".#owwwwwwo#.", ".#oooooooo#.", "..#oooooo#..", "...######...", ".....##.....", ".....##.....", ".....##....."],
  son: [".....##.....", "....#o#...#.", "...#oo#.#..#", "####oo#..#.#", "#wwooo#..#.#", "#wwooo#..#.#", "#wwooo#..#.#", "####oo#..#.#", "...#oo#.#..#", "....#o#...#.", ".....##....."],
  atelier: [".........##.", "........#oo#", ".......#ooo#", "......#ooo#.", ".....#ooo#..", ".....#oo#...", "....####....", "...#w#......", "..#w#.......", ".#w#........", "#w#.........", "##.........."],
  kit: [".##########.", "#oooo##oooo#", "#oooo##oooo#", "############", "#wwww##wwww#", "#wwww##wwww#", "#wwwwwwwwww#", "#wwwwwwwwww#", "############"],
};

function draw(grid, size, ink) {
  const w = grid[0].length, h = grid.length, n = Math.max(w, h);
  let r = "";
  grid.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = ink(ch, x);
    if (c) r += `<rect x="${x + ((n - w) >> 1)}" y="${y + ((n - h) >> 1)}" width="1" height="1" fill="${c}"/>`;
  }));
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
const pixel = (id, size) => draw(GRIDS[id] || GRIDS.atelier, size, ch => INKS[ch]);

// La couleur renseigne sur la pièce : DEL à sa couleur, résistance avec ses vrais anneaux.
const led = (colors, size) => draw(GRIDS.lumiere, size, (ch, x) => ch === "o" ? colors[Math.min(colors.length - 1, Math.floor((x - 2) / 8 * colors.length))] : INKS[ch]);
const RES = ["..############..", "..#a.b.c...t.#..", "###a.b.c...t.###", "###a.b.c...t.###", "..#a.b.c...t.#..", "..############.."];
const resistor = (bands, size) => {
  const ink = { ...INKS, a: bands[0], b: bands[1], c: bands[2], t: "#7A4A22" };
  const body = RES.map(r => r.replace(/#(a.*)#/, m => m.replace(/\./g, "e")));
  return draw(body, size, ch => ch === "e" ? "#E8D2A6" : ink[ch]);
};

const LINES = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 3 1.1-6.2L3 9.7l6.2-.9z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v5h5M9 12l6 6M15 12l-6 6"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
const line = (id, size = 24, full = false) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${full ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINES[id]}</svg>`;

return { pixel, led, resistor, line };
})();
