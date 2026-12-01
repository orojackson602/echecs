const M = require('../moteur.js');
const tests = [
 [M.FEN_DEPART, [20, 400, 8902, 197281]],
 ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
 ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
 ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
 ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
let ok = true;
for (const [fen, attendus] of tests) {
  const p = M.depuisFEN(fen);
  attendus.forEach((a, k) => { const n = M.perft(p, k + 1); if (n !== a) ok = false; console.log(n === a ? 'OK ' : 'ERR', fen.slice(0, 22), 'prof', k + 1, n, '/', a); });
}
const t = Date.now(); const m = M.meilleurCoup(M.depuisFEN(M.FEN_DEPART), 3); console.log('IA niveau 3 :', M.san(M.depuisFEN(M.FEN_DEPART), m), Date.now() - t, 'ms');
const t2 = Date.now(); const p2 = M.depuisFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'); console.log('IA niveau 3 (milieu de partie) :', M.san(p2, M.meilleurCoup(p2, 3)), Date.now() - t2, 'ms');
const mat = M.depuisFEN('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'); console.log('Mat en 1 trouvé :', M.san(mat, M.meilleurCoup(mat, 2)));
process.exit(ok ? 0 : 1);
