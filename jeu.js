// jeu.js — l'échiquier à l'écran : clics, glisser-déposer, ordinateur, historique.
(function () {
  'use strict';
  const M = window.Moteur;

  const SYMBOLE = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  const glyphe = (piece) => SYMBOLE[piece[1]] + '︎';
  const NOM_COULEUR = { w: 'Blancs', b: 'Noirs' };
  const VALEUR = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const CLE_SAUVEGARDE = 'echecs-partie-v1';

  const el = (id) => document.getElementById(id);
  const plateauEl = el('plateau');

  // ---------- État de la partie ----------
  let reglages = { mode: 'ordi', niveau: 2, couleur: 'w' };
  let positions = [];   // positions successives (la dernière = actuelle)
  let coups = [];       // { de, vers, promo, san }
  let retourne = false; // échiquier vu du côté des Noirs
  let choisie = -1;     // case sélectionnée
  let ordiReflechit = false;
  let jeton = 0;        // pour ignorer une réponse de l'ordinateur devenue inutile
  let enPromotion = null;

  const actuelle = () => positions[positions.length - 1];
  const cles = () => positions.map(M.cleRepetition);
  const etatActuel = () => M.etat(actuelle(), cles());
  const tourHumain = () =>
    reglages.mode === 'deux' || actuelle().trait === reglages.couleur;

  // ---------- Ordinateur (dans un « worker » si possible) ----------
  let worker = null;
  try {
    worker = new Worker('ordi.js');
    worker.onmessage = (e) => recevoirCoupOrdi(e.data.id, e.data.coup);
    worker.onerror = () => { worker = null; };
  } catch (_) { worker = null; }

  function lancerOrdi() {
    if (reglages.mode !== 'ordi' || etatActuel().fini || tourHumain()) return;
    ordiReflechit = true;
    const id = ++jeton;
    afficherStatut();
    const fen = M.versFEN(actuelle());
    setTimeout(() => {
      if (id !== jeton) return;
      if (worker) worker.postMessage({ id, fen, niveau: reglages.niveau });
      else {
        const c = M.meilleurCoup(M.depuisFEN(fen), reglages.niveau);
        recevoirCoupOrdi(id, c);
      }
    }, 350);
  }

  function recevoirCoupOrdi(id, coup) {
    if (id !== jeton) return;
    ordiReflechit = false;
    if (coup) jouerCoup(coup.de, coup.vers, coup.promo);
  }

  // ---------- Jouer un coup ----------
  function coupsDepuis(i) {
    return M.coupsLegaux(actuelle()).filter((m) => m.de === i);
  }

  function jouerCoup(de, vers, promo) {
    const p = actuelle();
    const legaux = M.coupsLegaux(p);
    const m = legaux.find((x) => x.de === de && x.vers === vers && (!x.promo || x.promo === (promo || 'Q')));
    if (!m) return false;
    const notation = M.san(p, m, legaux);
    positions.push(M.jouer(p, m));
    coups.push({ de, vers, promo: m.promo || null, san: notation });
    choisie = -1;
    sauvegarder();
    dessiner();
    lancerOrdi();
    return true;
  }

  function essayer(de, vers) {
    const possibles = coupsDepuis(de).filter((m) => m.vers === vers);
    if (!possibles.length) return false;
    if (possibles[0].promo) { demanderPromotion(de, vers); return true; }
    return jouerCoup(de, vers);
  }

  function demanderPromotion(de, vers) {
    enPromotion = { de, vers };
    const boite = el('promotion');
    const couleur = actuelle().trait;
    boite.innerHTML = '';
    const choix = document.createElement('div');
    choix.className = 'choix';
    for (const t of ['Q', 'R', 'B', 'N']) {
      const b = document.createElement('button');
      b.innerHTML = `<span class="piece ${couleur}">${glyphe(couleur + t)}</span>`;
      b.title = { Q: 'Dame', R: 'Tour', B: 'Fou', N: 'Cavalier' }[t];
      b.onclick = () => { boite.hidden = true; enPromotion = null; jouerCoup(de, vers, t); };
      choix.appendChild(b);
    }
    boite.appendChild(choix);
    boite.hidden = false;
  }

  // ---------- Affichage ----------
  function caseAffichee(k) { return retourne ? 63 - k : k; }

  function dessiner() {
    const p = actuelle();
    const e = etatActuel();
    const dernier = coups[coups.length - 1];
    const roiEnEchec = e.echec || (e.fini && e.resultat === 'mat') ? p.plateau.indexOf(p.trait + 'K') : -1;
    const cibles = choisie >= 0 ? coupsDepuis(choisie) : [];

    plateauEl.innerHTML = '';
    for (let k = 0; k < 64; k++) {
      const i = caseAffichee(k);
      const l = i >> 3, c = i & 7;
      const d = document.createElement('div');
      d.className = 'case ' + ((l + c) % 2 ? 'foncee' : 'claire');
      d.dataset.i = i;
      d.setAttribute('role', 'gridcell');
      d.setAttribute('aria-label', M.nomCase(i));
      if (dernier && (i === dernier.de || i === dernier.vers)) d.classList.add('dernier');
      if (i === choisie) d.classList.add('choisie');
      if (i === roiEnEchec) d.classList.add('echec');

      if (k % 8 === 0) d.insertAdjacentHTML('beforeend', `<span class="coord chiffre">${8 - l}</span>`);
      if (k >= 56) d.insertAdjacentHTML('beforeend', `<span class="coord lettre">${'abcdefgh'[c]}</span>`);

      const x = p.plateau[i];
      if (x) d.insertAdjacentHTML('beforeend', `<span class="piece ${x[0]}">${glyphe(x)}</span>`);
      const cible = cibles.find((m) => m.vers === i);
      if (cible) d.insertAdjacentHTML('beforeend', `<span class="cible${cible.prise ? ' prise' : ''}"></span>`);
      plateauEl.appendChild(d);
    }

    afficherJoueurs();
    afficherStatut();
    afficherCoups();
    el('btn-annuler').disabled = coups.length === 0;
  }

  function afficherJoueurs() {
    const bas = retourne ? 'b' : 'w';
    const haut = M.adverse(bas);
    const nom = (c) => {
      if (reglages.mode === 'deux') return NOM_COULEUR[c];
      return c === reglages.couleur ? `Toi (${NOM_COULEUR[c]})` : `Ordinateur · ${['', 'débutant', 'moyen', 'fort'][reglages.niveau]}`;
    };
    el('nom-bas').textContent = nom(bas);
    el('nom-haut').textContent = nom(haut);
    const trait = actuelle().trait;
    const fini = etatActuel().fini;
    document.querySelector('.joueur-bas').classList.toggle('actif', !fini && trait === bas);
    document.querySelector('.joueur-haut').classList.toggle('actif', !fini && trait === haut);

    // pièces prises + avance matérielle
    const depart = { P: 8, N: 2, B: 2, R: 2, Q: 1 };
    const compte = { w: {}, b: {} };
    for (const x of actuelle().plateau) if (x) compte[x[0]][x[1]] = (compte[x[0]][x[1]] || 0) + 1;
    const points = { w: 0, b: 0 };
    const prisesPar = { w: '', b: '' };
    for (const couleur of ['w', 'b']) {
      for (const t of ['Q', 'R', 'B', 'N', 'P']) {
        const n = compte[couleur][t] || 0;
        points[couleur] += n * VALEUR[t];
        const manquantes = Math.max(0, depart[t] - n);
        prisesPar[M.adverse(couleur)] += glyphe(couleur + t).repeat(manquantes);
      }
    }
    const ecrire = (id, c) => {
      const avance = points[c] - points[M.adverse(c)];
      el(id).innerHTML = prisesPar[c] + (avance > 0 ? `<span class="avance">+${avance}</span>` : '');
    };
    ecrire('prises-bas', bas);
    ecrire('prises-haut', haut);
  }

  function afficherStatut() {
    const s = el('statut');
    const e = etatActuel();
    const trait = actuelle().trait;
    s.classList.toggle('fin', e.fini);
    if (e.fini) {
      const textes = {
        mat: `Échec et mat ! Les ${NOM_COULEUR[e.gagnant]} gagnent.`,
        pat: 'Pat : partie nulle.',
        '50coups': 'Partie nulle (règle des 50 coups).',
        materiel: 'Partie nulle : plus assez de pièces pour mater.',
        repetition: 'Partie nulle par triple répétition.',
      };
      let t = textes[e.resultat];
      if (e.resultat === 'mat' && reglages.mode === 'ordi') t += e.gagnant === reglages.couleur ? ' Bravo !' : ' Revanche ?';
      s.textContent = t;
    } else if (ordiReflechit) {
      s.textContent = "L'ordinateur réfléchit…";
    } else {
      s.textContent = (e.echec ? 'Échec ! ' : '') + `Aux ${NOM_COULEUR[trait]} de jouer`;
    }
  }

  function afficherCoups() {
    const liste = el('coups');
    liste.innerHTML = '';
    for (let k = 0; k < coups.length; k += 2) {
      const li = document.createElement('li');
      const a = document.createElement('span');
      a.textContent = coups[k].san;
      if (k === coups.length - 1) a.className = 'dernier';
      li.appendChild(a);
      if (coups[k + 1]) {
        const b = document.createElement('span');
        b.textContent = coups[k + 1].san;
        if (k + 1 === coups.length - 1) b.className = 'dernier';
        li.appendChild(b);
      }
      liste.appendChild(li);
    }
    liste.scrollTop = liste.scrollHeight;
  }

  // ---------- Souris / doigt : cliquer ou glisser ----------
  let glisse = null; // { de, fantome, bouge }

  function caseSous(x, y) {
    const d = document.elementFromPoint(x, y);
    const c = d && d.closest('.case');
    return c ? Number(c.dataset.i) : -1;
  }

  plateauEl.addEventListener('pointerdown', (ev) => {
    if (enPromotion || ordiReflechit || etatActuel().fini || !tourHumain()) return;
    const i = caseSous(ev.clientX, ev.clientY);
    if (i < 0) return;
    const x = actuelle().plateau[i];

    if (choisie >= 0 && i !== choisie && coupsDepuis(choisie).some((m) => m.vers === i)) {
      essayer(choisie, i);
      return;
    }
    if (x && x[0] === actuelle().trait && coupsDepuis(i).length) {
      const dejaChoisie = choisie === i;
      choisie = i;
      dessiner();
      const caseEl = plateauEl.querySelector(`[data-i="${i}"]`);
      const fantome = caseEl.querySelector('.piece').cloneNode(true);
      fantome.classList.add('glisse');
      fantome.style.left = ev.clientX + 'px';
      fantome.style.top = ev.clientY + 'px';
      fantome.style.fontSize = getComputedStyle(caseEl.querySelector('.piece')).fontSize;
      document.body.appendChild(fantome);
      caseEl.classList.add('depart-glisse');
      glisse = { de: i, fantome, bouge: false, dejaChoisie };
      try { plateauEl.setPointerCapture(ev.pointerId); } catch (_) { /* pas grave */ }
    } else {
      choisie = -1;
      dessiner();
    }
  });

  plateauEl.addEventListener('pointermove', (ev) => {
    if (!glisse) return;
    glisse.bouge = true;
    glisse.fantome.style.left = ev.clientX + 'px';
    glisse.fantome.style.top = ev.clientY + 'px';
  });

  function finGlisse(ev) {
    if (!glisse) return;
    const { de, fantome, dejaChoisie } = glisse;
    glisse = null;
    fantome.remove();
    const vers = caseSous(ev.clientX, ev.clientY);
    if (vers >= 0 && vers !== de && essayer(de, vers)) return;
    if (vers === de && dejaChoisie) choisie = -1; // second clic sur la même pièce : désélection
    dessiner();
  }
  plateauEl.addEventListener('pointerup', finGlisse);
  plateauEl.addEventListener('pointercancel', finGlisse);

  // ---------- Boutons ----------
  el('btn-retourner').onclick = () => { retourne = !retourne; dessiner(); };

  el('btn-annuler').onclick = () => {
    if (!coups.length) return;
    jeton++; // annule une éventuelle réflexion en cours
    ordiReflechit = false;
    let n = 1;
    if (reglages.mode === 'ordi') {
      // revenir jusqu'à ce que ce soit de nouveau à toi
      n = actuelle().trait === reglages.couleur ? 2 : 1;
      n = Math.min(n, coups.length);
    }
    for (let k = 0; k < n; k++) { positions.pop(); coups.pop(); }
    choisie = -1;
    el('promotion').hidden = true; enPromotion = null;
    sauvegarder();
    dessiner();
    lancerOrdi();
  };

  const dlg = el('dlg-nouvelle');
  const form = dlg.querySelector('form');
  form.addEventListener('change', () => form.classList.toggle('deux', form.mode.value === 'deux'));
  el('btn-nouvelle').onclick = () => {
    form.mode.value = reglages.mode;
    form.niveau.value = String(reglages.niveau);
    form.classList.toggle('deux', reglages.mode === 'deux');
    dlg.showModal();
  };
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'ok') return;
    let couleur = form.couleur.value;
    if (couleur === 'hasard') couleur = Math.random() < 0.5 ? 'w' : 'b';
    nouvellePartie({ mode: form.mode.value, niveau: Number(form.niveau.value), couleur });
  });

  function nouvellePartie(r) {
    jeton++;
    ordiReflechit = false;
    reglages = r;
    positions = [M.depuisFEN(M.FEN_DEPART)];
    coups = [];
    choisie = -1;
    retourne = r.mode === 'ordi' && r.couleur === 'b';
    el('promotion').hidden = true; enPromotion = null;
    sauvegarder();
    dessiner();
    lancerOrdi();
  }

  // ---------- Sauvegarde (la partie reprend si on ferme la page) ----------
  function sauvegarder() {
    try {
      localStorage.setItem(CLE_SAUVEGARDE, JSON.stringify({
        reglages, retourne, coups: coups.map(({ de, vers, promo }) => ({ de, vers, promo })),
      }));
    } catch (_) { /* navigation privée : tant pis */ }
  }

  function restaurer() {
    try {
      const s = JSON.parse(localStorage.getItem(CLE_SAUVEGARDE));
      if (!s) return false;
      reglages = s.reglages;
      retourne = s.retourne;
      positions = [M.depuisFEN(M.FEN_DEPART)];
      coups = [];
      for (const c of s.coups) {
        const p = actuelle();
        const legaux = M.coupsLegaux(p);
        const m = legaux.find((x) => x.de === c.de && x.vers === c.vers && (x.promo || null) === (c.promo || null));
        if (!m) break;
        coups.push({ ...c, san: M.san(p, m, legaux) });
        positions.push(M.jouer(p, m));
      }
      return true;
    } catch (_) { return false; }
  }

  if (restaurer()) { dessiner(); lancerOrdi(); }
  else nouvellePartie(reglages);
})();
