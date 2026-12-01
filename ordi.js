// ordi.js — l'ordinateur réfléchit ici, à part, pour que l'échiquier reste fluide.
// Deux sortes de demandes : « jouer » (choisir un coup) et « analyser » (indice / barre d'avantage).
importScripts('moteur.js');

const simple = (m) => m && { de: m.de, vers: m.vers, promo: m.promo || null };

self.onmessage = (e) => {
  const { id, type, fen, niveau, prof } = e.data;
  const p = Moteur.depuisFEN(fen);
  if (type === 'analyser') {
    const a = Moteur.analyser(p, prof);
    self.postMessage({ id, type, coup: simple(a.coup), score: a.score, mat: a.mat });
  } else {
    self.postMessage({ id, type: 'jouer', coup: simple(Moteur.meilleurCoup(p, niveau)) });
  }
};
