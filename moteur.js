// moteur.js — règles complètes des échecs + adversaire (recherche alpha-bêta)
// Plateau : tableau de 64 cases, index 0 = a8, 7 = h8, 56 = a1, 63 = h1.
// Pièce : 'wP' (pion blanc), 'bK' (roi noir)… ou null pour une case vide.

(function (racine) {
  'use strict';

  const FEN_DEPART = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const COLONNES = 'abcdefgh';

  const ligne = (i) => i >> 3;
  const col = (i) => i & 7;
  const dans = (l, c) => l >= 0 && l < 8 && c >= 0 && c < 8;
  const nomCase = (i) => COLONNES[col(i)] + (8 - ligne(i));
  const indexCase = (nom) => (8 - Number(nom[1])) * 8 + COLONNES.indexOf(nom[0]);
  const adverse = (c) => (c === 'w' ? 'b' : 'w');

  const DIR_CAVALIER = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const DIR_ROI = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DIR_FOU = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const DIR_TOUR = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // ---------- Position ----------

  function depuisFEN(fen) {
    const [placement, trait, roques, ep, demi, numero] = fen.trim().split(/\s+/);
    const plateau = new Array(64).fill(null);
    let i = 0;
    for (const ch of placement) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) { i += Number(ch); continue; }
      const couleur = ch === ch.toUpperCase() ? 'w' : 'b';
      plateau[i++] = couleur + ch.toUpperCase();
    }
    return {
      plateau,
      trait: trait || 'w',
      roques: roques && roques !== '-' ? roques : '',
      ep: ep && ep !== '-' ? indexCase(ep) : -1,
      demiCoups: Number(demi || 0),
      numero: Number(numero || 1),
    };
  }

  function versFEN(p) {
    let s = '';
    for (let l = 0; l < 8; l++) {
      let vide = 0;
      for (let c = 0; c < 8; c++) {
        const x = p.plateau[l * 8 + c];
        if (!x) { vide++; continue; }
        if (vide) { s += vide; vide = 0; }
        s += x[0] === 'w' ? x[1] : x[1].toLowerCase();
      }
      if (vide) s += vide;
      if (l < 7) s += '/';
    }
    return `${s} ${p.trait} ${p.roques || '-'} ${p.ep >= 0 ? nomCase(p.ep) : '-'} ${p.demiCoups} ${p.numero}`;
  }

  // Clé de répétition : placement + trait + roques + prise en passant
  const cleRepetition = (p) => versFEN(p).split(' ').slice(0, 4).join(' ');

  // ---------- Attaques ----------

  function caseAttaquee(p, i, par) {
    const b = p.plateau, l = ligne(i), c = col(i);
    // pions
    const dl = par === 'w' ? 1 : -1; // un pion blanc attaque vers le haut, donc il est en dessous
    for (const dc of [-1, 1]) {
      const ll = l + dl, cc = c + dc;
      if (dans(ll, cc) && b[ll * 8 + cc] === par + 'P') return true;
    }
    for (const [a, d] of DIR_CAVALIER) {
      const ll = l + a, cc = c + d;
      if (dans(ll, cc) && b[ll * 8 + cc] === par + 'N') return true;
    }
    for (const [a, d] of DIR_ROI) {
      const ll = l + a, cc = c + d;
      if (dans(ll, cc) && b[ll * 8 + cc] === par + 'K') return true;
    }
    for (const [dirs, types] of [[DIR_FOU, 'BQ'], [DIR_TOUR, 'RQ']]) {
      for (const [a, d] of dirs) {
        let ll = l + a, cc = c + d;
        while (dans(ll, cc)) {
          const x = b[ll * 8 + cc];
          if (x) {
            if (x[0] === par && types.includes(x[1])) return true;
            break;
          }
          ll += a; cc += d;
        }
      }
    }
    return false;
  }

  const caseDuRoi = (p, couleur) => p.plateau.indexOf(couleur + 'K');
  const enEchec = (p, couleur = p.trait) => caseAttaquee(p, caseDuRoi(p, couleur), adverse(couleur));

  // ---------- Génération des coups ----------
  // Coup : { de, vers, piece, prise, promo, ep (prise en passant), roque ('K'|'Q') }

  function coupsPseudo(p) {
    const b = p.plateau, moi = p.trait, lui = adverse(moi), res = [];
    for (let i = 0; i < 64; i++) {
      const x = b[i];
      if (!x || x[0] !== moi) continue;
      const t = x[1], l = ligne(i), c = col(i);
      if (t === 'P') {
        const sens = moi === 'w' ? -1 : 1;
        const depart = moi === 'w' ? 6 : 1;
        const derniere = moi === 'w' ? 0 : 7;
        const ajoute = (vers, prise, ep) => {
          if (ligne(vers) === derniere) {
            for (const promo of ['Q', 'R', 'B', 'N']) res.push({ de: i, vers, piece: x, prise, promo });
          } else res.push({ de: i, vers, piece: x, prise, ep });
        };
        const un = (l + sens) * 8 + c;
        if (dans(l + sens, c) && !b[un]) {
          ajoute(un, null);
          const deux = (l + 2 * sens) * 8 + c;
          if (l === depart && !b[deux]) res.push({ de: i, vers: deux, piece: x, prise: null, double: true });
        }
        for (const dc of [-1, 1]) {
          const ll = l + sens, cc = c + dc;
          if (!dans(ll, cc)) continue;
          const v = ll * 8 + cc;
          if (b[v] && b[v][0] === lui) ajoute(v, b[v]);
          else if (v === p.ep) ajoute(v, lui + 'P', true);
        }
      } else if (t === 'N' || t === 'K') {
        for (const [a, d] of t === 'N' ? DIR_CAVALIER : DIR_ROI) {
          const ll = l + a, cc = c + d;
          if (!dans(ll, cc)) continue;
          const v = ll * 8 + cc;
          if (!b[v] || b[v][0] === lui) res.push({ de: i, vers: v, piece: x, prise: b[v] });
        }
        if (t === 'K') {
          const base = moi === 'w' ? 60 : 4;
          const [cK, cQ] = moi === 'w' ? ['K', 'Q'] : ['k', 'q'];
          if (i === base && !caseAttaquee(p, base, lui)) {
            if (p.roques.includes(cK) && !b[base + 1] && !b[base + 2] && b[base + 3] === moi + 'R' &&
                !caseAttaquee(p, base + 1, lui) && !caseAttaquee(p, base + 2, lui)) {
              res.push({ de: i, vers: base + 2, piece: x, prise: null, roque: 'K' });
            }
            if (p.roques.includes(cQ) && !b[base - 1] && !b[base - 2] && !b[base - 3] && b[base - 4] === moi + 'R' &&
                !caseAttaquee(p, base - 1, lui) && !caseAttaquee(p, base - 2, lui)) {
              res.push({ de: i, vers: base - 2, piece: x, prise: null, roque: 'Q' });
            }
          }
        }
      } else {
        const dirs = t === 'B' ? DIR_FOU : t === 'R' ? DIR_TOUR : DIR_ROI;
        for (const [a, d] of dirs) {
          let ll = l + a, cc = c + d;
          while (dans(ll, cc)) {
            const v = ll * 8 + cc;
            if (b[v]) {
              if (b[v][0] === lui) res.push({ de: i, vers: v, piece: x, prise: b[v] });
              break;
            }
            res.push({ de: i, vers: v, piece: x, prise: null });
            ll += a; cc += d;
          }
        }
      }
    }
    return res;
  }

  function jouer(p, m) {
    const b = p.plateau.slice();
    const moi = p.trait;
    b[m.de] = null;
    b[m.vers] = m.promo ? moi + m.promo : m.piece;
    if (m.ep) b[m.vers + (moi === 'w' ? 8 : -8)] = null;
    if (m.roque === 'K') { b[m.vers - 1] = b[m.vers + 1]; b[m.vers + 1] = null; }
    if (m.roque === 'Q') { b[m.vers + 1] = b[m.vers - 2]; b[m.vers - 2] = null; }

    let roques = p.roques;
    const retire = (s) => { roques = roques.replace(s, ''); };
    if (m.piece === 'wK') { retire('K'); retire('Q'); }
    if (m.piece === 'bK') { retire('k'); retire('q'); }
    for (const [caseT, droit] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) {
      if (m.de === caseT || m.vers === caseT) retire(droit);
    }

    return {
      plateau: b,
      trait: adverse(moi),
      roques,
      ep: m.double ? (m.de + m.vers) / 2 : -1,
      demiCoups: m.piece[1] === 'P' || m.prise ? 0 : p.demiCoups + 1,
      numero: p.numero + (moi === 'b' ? 1 : 0),
    };
  }

  function coupsLegaux(p) {
    return coupsPseudo(p).filter((m) => !enEchec(jouer(p, m), p.trait));
  }

  // ---------- Notation algébrique (SAN) ----------

  const LETTRE = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C', P: '' }; // notation française

  function san(p, m, legaux = coupsLegaux(p)) {
    let s;
    if (m.roque) s = m.roque === 'K' ? 'O-O' : 'O-O-O';
    else {
      const t = m.piece[1];
      s = LETTRE[t];
      if (t === 'P') {
        if (m.prise) s += COLONNES[col(m.de)] + 'x';
      } else {
        const rivaux = legaux.filter((o) => o.piece === m.piece && o.vers === m.vers && o.de !== m.de);
        if (rivaux.length) {
          const memeCol = rivaux.some((o) => col(o.de) === col(m.de));
          const memeLigne = rivaux.some((o) => ligne(o.de) === ligne(m.de));
          if (!memeCol) s += COLONNES[col(m.de)];
          else if (!memeLigne) s += 8 - ligne(m.de);
          else s += nomCase(m.de);
        }
        if (m.prise) s += 'x';
      }
      s += nomCase(m.vers);
      if (m.promo) s += '=' + LETTRE[m.promo];
    }
    const apres = jouer(p, m);
    if (enEchec(apres)) s += coupsLegaux(apres).length ? '+' : '#';
    return s;
  }

  // ---------- Fin de partie ----------

  function materielInsuffisant(p) {
    const pieces = p.plateau.filter((x) => x && x[1] !== 'K');
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && 'NB'.includes(pieces[0][1])) return true;
    if (pieces.every((x) => x[1] === 'B')) {
      const couleurs = new Set();
      p.plateau.forEach((x, i) => { if (x && x[1] === 'B') couleurs.add((ligne(i) + col(i)) % 2); });
      return couleurs.size === 1;
    }
    return false;
  }

  // historique : liste des clés de répétition des positions déjà vues (position actuelle comprise)
  function etat(p, historique = []) {
    const legaux = coupsLegaux(p);
    if (!legaux.length) {
      return enEchec(p) ? { fini: true, resultat: 'mat', gagnant: adverse(p.trait) } : { fini: true, resultat: 'pat' };
    }
    if (p.demiCoups >= 100) return { fini: true, resultat: '50coups' };
    if (materielInsuffisant(p)) return { fini: true, resultat: 'materiel' };
    const cle = cleRepetition(p);
    if (historique.filter((k) => k === cle).length >= 3) return { fini: true, resultat: 'repetition' };
    return { fini: false, echec: enEchec(p) };
  }

  // ---------- Évaluation ----------

  const VALEUR = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

  // Tables de position (point de vue des Blancs, index 0 = a8)
  const TABLE = {
    P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
      20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    KFin: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
      -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
  };

  // Score du point de vue du joueur au trait
  function evaluer(p) {
    let s = 0, dames = 0, mineures = 0;
    for (const x of p.plateau) if (x && (x[1] === 'Q')) dames++; else if (x && 'NBR'.includes(x[1])) mineures++;
    const finale = dames === 0 || (dames <= 2 && mineures <= 2);
    for (let i = 0; i < 64; i++) {
      const x = p.plateau[i];
      if (!x) continue;
      const t = x[1];
      const idx = x[0] === 'w' ? i : (7 - ligne(i)) * 8 + col(i);
      const table = t === 'K' && finale ? TABLE.KFin : TABLE[t];
      const v = VALEUR[t] + table[idx];
      s += x[0] === 'w' ? v : -v;
    }
    return p.trait === 'w' ? s : -s;
  }

  // ---------- Recherche ----------

  const MAT = 100000;

  function trierCoups(coups) {
    return coups.sort((a, b) => {
      const sa = (a.prise ? 10 * VALEUR[a.prise[1]] - VALEUR[a.piece[1]] : 0) + (a.promo ? 800 : 0);
      const sb = (b.prise ? 10 * VALEUR[b.prise[1]] - VALEUR[b.piece[1]] : 0) + (b.promo ? 800 : 0);
      return sb - sa;
    });
  }

  function quiescence(p, alpha, beta, ctx, prof = 0) {
    ctx.noeuds++;
    const base = evaluer(p);
    if (base >= beta) return beta;
    if (base > alpha) alpha = base;
    if (prof > 6) return alpha;
    const prises = trierCoups(coupsPseudo(p).filter((m) => m.prise || m.promo));
    for (const m of prises) {
      const q = jouer(p, m);
      if (enEchec(q, p.trait)) continue;
      const v = -quiescence(q, -beta, -alpha, ctx, prof + 1);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function alphabeta(p, prof, alpha, beta, ply, ctx) {
    if (ctx.limite && ctx.noeuds > ctx.limite) ctx.stop = true;
    if (ctx.stop) return 0;
    if (prof <= 0) return quiescence(p, alpha, beta, ctx);
    ctx.noeuds++;
    const coups = trierCoups(coupsLegaux(p));
    if (!coups.length) return enEchec(p) ? -MAT + ply : 0;
    if (p.demiCoups >= 100) return 0;
    for (const m of coups) {
      const v = -alphabeta(jouer(p, m), prof - 1, -beta, -alpha, ply + 1, ctx);
      if (ctx.stop) return 0;
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  // Cherche et note tous les coups (du meilleur au moins bon), du point de vue du joueur au trait
  function chercher(p, profMax, limite = 600000) {
    const coups = coupsLegaux(p);
    if (!coups.length) return [];
    const ctx = { noeuds: 0, limite, stop: false };
    let notes = trierCoups(coups.slice()).map((m) => ({ m, v: 0 }));
    // approfondissement progressif : on garde le dernier résultat complet
    for (let prof = 1; prof <= profMax; prof++) {
      const essai = [];
      let alpha = -Infinity;
      for (const { m } of notes) {
        const v = -alphabeta(jouer(p, m), prof - 1, -MAT - 1, MAT + 1, 1, ctx);
        if (ctx.stop) break;
        essai.push({ m, v });
        if (v > alpha) alpha = v;
      }
      if (ctx.stop) break;
      notes = essai.sort((a, b) => b.v - a.v);
    }
    return notes;
  }

  // niveau : 1 (débutant), 2 (moyen), 3 (fort)
  function meilleurCoup(p, niveau = 2) {
    const reglage = { 1: { prof: 1, hasard: 120 }, 2: { prof: 2, hasard: 25 }, 3: { prof: 4, hasard: 0 } }[niveau];
    const notes = chercher(p, reglage.prof);
    if (!notes.length) return null;
    // un peu de hasard aux petits niveaux pour paraître humain
    const meilleur = notes[0].v;
    const candidats = notes.filter((n) => n.v >= meilleur - reglage.hasard);
    return candidats[Math.floor(Math.random() * candidats.length)].m;
  }

  // Analyse : meilleur coup + note du point de vue des BLANCS (en centièmes de pion)
  // mat : nombre de coups avant le mat (positif = les Blancs matent), sinon null
  function analyser(p, prof = 3) {
    const e = etat(p);
    if (e.fini) {
      const v = e.resultat === 'mat' ? (e.gagnant === 'w' ? MAT : -MAT) : 0;
      return { coup: null, score: v, mat: e.resultat === 'mat' ? 0 : null };
    }
    const notes = chercher(p, prof, 400000);
    const v = notes[0].v;
    const blanc = p.trait === 'w' ? v : -v;
    let mat = null;
    if (Math.abs(v) > MAT - 1000) {
      const demi = MAT - Math.abs(v);
      mat = Math.sign(blanc) * Math.ceil(demi / 2);
    }
    return { coup: notes[0].m, score: blanc, mat };
  }

  // ---------- Test « perft » (compte les positions, pour vérifier les règles) ----------
  function perft(p, prof) {
    if (prof === 0) return 1;
    let n = 0;
    for (const m of coupsLegaux(p)) n += perft(jouer(p, m), prof - 1);
    return n;
  }

  const Moteur = {
    FEN_DEPART, depuisFEN, versFEN, coupsLegaux, jouer, san, etat, enEchec,
    meilleurCoup, analyser, evaluer, perft, nomCase, indexCase, cleRepetition, adverse,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Moteur;
  else racine.Moteur = Moteur;
})(typeof self !== 'undefined' ? self : this);
