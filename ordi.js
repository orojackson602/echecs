// ordi.js — l'ordinateur réfléchit ici, à part, pour que l'échiquier reste fluide.
importScripts('moteur.js');

self.onmessage = (e) => {
  const { id, fen, niveau } = e.data;
  const p = Moteur.depuisFEN(fen);
  const coup = Moteur.meilleurCoup(p, niveau);
  self.postMessage({ id, coup: coup && { de: coup.de, vers: coup.vers, promo: coup.promo || null } });
};
