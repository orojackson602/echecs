// jeu.js — l'échiquier à l'écran : clics, glisser-déposer, ordinateur, pendule,
// indices, barre d'avantage, thèmes, sons et animations.
(function () {
  'use strict';
  const M = window.Moteur;

  const SYMBOLE = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  const glyphe = (piece) => SYMBOLE[piece[1]] + '︎';
  const NOM_COULEUR = { w: 'Blancs', b: 'Noirs' };
  const NOM_PIECE = { K: 'roi', Q: 'dame', R: 'tour', B: 'fou', N: 'cavalier', P: 'pion' };
  const VALEUR = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const CLE_PARTIE = 'echecs-partie-v2';
  const CLE_PREFS = 'echecs-preferences';

  const el = (id) => document.getElementById(id);
  const plateauEl = el('plateau');

  // ---------- Préférences (thème, sons…) ----------
  let prefs = { theme: 'neon', son: true, anim: true, barre: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(CLE_PREFS)) || {}); } catch (_) {}
  const sauverPrefs = () => { try { localStorage.setItem(CLE_PREFS, JSON.stringify(prefs)); } catch (_) {} };

  function appliquerPrefs() {
    document.documentElement.dataset.theme = prefs.theme;
    el('choix-theme').value = prefs.theme;
    el('choix-son').checked = prefs.son;
    el('choix-anim').checked = prefs.anim;
    el('choix-barre').checked = prefs.barre;
    el('barre').hidden = !prefs.barre;
  }
  el('choix-theme').onchange = (e) => { prefs.theme = e.target.value; sauverPrefs(); appliquerPrefs(); };
  el('choix-son').onchange = (e) => { prefs.son = e.target.checked; sauverPrefs(); if (prefs.son) son('coup'); };
  el('choix-anim').onchange = (e) => { prefs.anim = e.target.checked; sauverPrefs(); };
  el('choix-barre').onchange = (e) => { prefs.barre = e.target.checked; sauverPrefs(); appliquerPrefs(); demanderAnalyse(); };

  // ---------- Sons (fabriqués directement, sans fichier) ----------
  let audio = null;
  function son(type) {
    if (!prefs.son) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (_) { return; }
    const t0 = audio.currentTime;
    const note = (freq, debut, duree, volume = 0.25, forme = 'sine') => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = forme; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + debut);
      g.gain.exponentialRampToValueAtTime(volume, t0 + debut + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + debut + duree);
      o.connect(g).connect(audio.destination);
      o.start(t0 + debut); o.stop(t0 + debut + duree + 0.02);
    };
    const toc = (debut, grave, volume) => { // bruit de pièce en bois posée
      const n = audio.sampleRate * 0.06, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
      const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.frequency.value = grave; f.Q.value = 3; g.gain.value = volume;
      s.connect(f).connect(g).connect(audio.destination); s.start(t0 + debut);
    };
    switch (type) {
      case 'coup': toc(0, 1400, 1.6); note(220, 0, 0.07, 0.08, 'triangle'); break;
      case 'prise': toc(0, 900, 2.2); toc(0.05, 1600, 1.2); note(160, 0, 0.1, 0.1, 'triangle'); break;
      case 'roque': toc(0, 1400, 1.4); toc(0.12, 1300, 1.4); break;
      case 'echec': note(660, 0, 0.12, 0.18, 'square'); note(880, 0.1, 0.18, 0.15, 'square'); break;
      case 'victoire': [523, 659, 784, 1047].forEach((f, k) => note(f, k * 0.12, 0.35, 0.2, 'triangle')); break;
      case 'defaite': [392, 330, 262].forEach((f, k) => note(f, k * 0.18, 0.4, 0.18, 'triangle')); break;
      case 'nulle': note(440, 0, 0.3, 0.15, 'triangle'); note(440, 0.25, 0.4, 0.12, 'triangle'); break;
      case 'tic': note(1200, 0, 0.04, 0.06, 'square'); break;
      case 'indice': note(880, 0, 0.12, 0.12); note(1320, 0.08, 0.2, 0.1); break;
    }
  }

  // ---------- État de la partie ----------
  let reglages = { mode: 'ordi', niveau: 2, couleur: 'w', cadence: '0+0' };
  let positions = [];   // positions successives (la dernière = actuelle)
  let coups = [];       // { de, vers, promo, san }
  let retourne = false;
  let choisie = -1;
  let ordiReflechit = false;
  let jeton = 0;        // pour ignorer une réponse de l'ordinateur devenue inutile
  let enPromotion = null;
  let finForcee = null; // fin au temps
  let indice = null;    // { de, vers }

  // Pendule : temps restant (ms) après chaque coup, pour pouvoir annuler
  let temps = { w: 0, b: 0 };
  let historiqueTemps = [];
  let debutTour = 0;
  const cadence = () => {
    const [base, inc] = (reglages.cadence || '0+0').split('+').map(Number);
    return { base: base * 60000, inc: inc * 1000, active: base > 0 };
  };

  const actuelle = () => positions[positions.length - 1];
  const cles = () => positions.map(M.cleRepetition);
  const etatActuel = () => finForcee || M.etat(actuelle(), cles());
  const tourHumain = () => reglages.mode === 'deux' || actuelle().trait === reglages.couleur;
  const penduleTourne = () => cadence().active && coups.length > 0 && !etatActuel().fini;

  // ---------- L'ordinateur (dans des « workers » si possible) ----------
  function creerWorker(surMessage) {
    try {
      const w = new Worker('ordi.js');
      w.onmessage = (e) => surMessage(e.data);
      return w;
    } catch (_) { return null; }
  }
  const workerJeu = creerWorker((d) => recevoirCoupOrdi(d.id, d.coup));
  const workerAnalyse = creerWorker((d) => recevoirAnalyse(d));

  function lancerOrdi() {
    if (reglages.mode !== 'ordi' || etatActuel().fini || tourHumain()) return;
    ordiReflechit = true;
    const id = ++jeton;
    afficherStatut();
    const fen = M.versFEN(actuelle());
    setTimeout(() => {
      if (id !== jeton) return;
      if (workerJeu) workerJeu.postMessage({ id, type: 'jouer', fen, niveau: reglages.niveau });
      else recevoirCoupOrdi(id, M.meilleurCoup(M.depuisFEN(fen), reglages.niveau));
    }, 350);
  }

  function recevoirCoupOrdi(id, coup) {
    if (id !== jeton) return;
    ordiReflechit = false;
    if (coup) jouerCoup(coup.de, coup.vers, coup.promo, true);
  }

  // Analyse : barre d'avantage (rapide) et indice (plus profond)
  let jetonAnalyse = 0;
  let demandeIndice = false;
  function demanderAnalyse(pourIndice = false) {
    const id = ++jetonAnalyse;
    demandeIndice = pourIndice;
    if (!pourIndice && !prefs.barre) return;
    const fen = M.versFEN(actuelle());
    const prof = pourIndice ? 4 : 3;
    if (workerAnalyse) workerAnalyse.postMessage({ id, type: 'analyser', fen, prof });
    else setTimeout(() => {
      const a = M.analyser(M.depuisFEN(fen), prof);
      recevoirAnalyse({ id, coup: a.coup, score: a.score, mat: a.mat });
    }, 30);
  }

  function recevoirAnalyse({ id, coup, score, mat }) {
    if (id !== jetonAnalyse) return;
    afficherBarre(score, mat);
    if (demandeIndice && coup) {
      demandeIndice = false;
      indice = coup;
      const p = actuelle();
      const piece = p.plateau[coup.de];
      el('conseil').hidden = false;
      el('conseil').textContent =
        `💡 Essaie de jouer ton ${NOM_PIECE[piece[1]]} de ${M.nomCase(coup.de)} à ${M.nomCase(coup.vers)}.` +
        (mat && Math.sign(mat) === (p.trait === 'w' ? 1 : -1) ? ` Il y a un mat en ${Math.abs(mat)} !` : '');
      son('indice');
      dessiner();
    }
  }

  function afficherBarre(score, mat) {
    let pctBlancs, texte;
    if (mat !== null && mat !== undefined) {
      pctBlancs = score > 0 ? 100 : score < 0 ? 0 : 50;
      texte = mat === 0 ? (score > 0 ? '1-0' : '0-1') : 'M' + Math.abs(mat);
    } else {
      pctBlancs = 50 + 50 * Math.tanh(score / 500);
      texte = (score > 0 ? '+' : '') + (score / 100).toFixed(1);
    }
    el('barre-blancs').style.height = pctBlancs + '%';
    el('barre-texte').textContent = texte;
    el('barre').title = `Avantage : ${texte} (positif = les Blancs sont mieux)`;
  }

  // ---------- Jouer un coup ----------
  const coupsDepuis = (i) => M.coupsLegaux(actuelle()).filter((m) => m.de === i);

  function jouerCoup(de, vers, promo, animer) {
    const p = actuelle();
    const legaux = M.coupsLegaux(p);
    const m = legaux.find((x) => x.de === de && x.vers === vers && (!x.promo || x.promo === (promo || 'Q')));
    if (!m) return false;

    // pendule
    const c = cadence();
    if (c.active) {
      const maintenant = performance.now();
      if (coups.length > 0) temps[p.trait] -= maintenant - debutTour;
      temps[p.trait] += c.inc;
      debutTour = maintenant;
    }

    const notation = M.san(p, m, legaux);
    positions.push(M.jouer(p, m));
    coups.push({ de, vers, promo: m.promo || null, san: notation });
    historiqueTemps.push({ ...temps });
    choisie = -1;
    indice = null;
    el('conseil').hidden = true;

    const e = etatActuel();
    if (e.fini) annoncerFin(e);
    else if (e.echec) son('echec');
    else son(m.roque ? 'roque' : m.prise ? 'prise' : 'coup');

    sauvegarder();
    dessiner(animer ? m : null);
    demanderAnalyse();
    lancerOrdi();
    return true;
  }

  function essayer(de, vers, animer) {
    const possibles = coupsDepuis(de).filter((m) => m.vers === vers);
    if (!possibles.length) return false;
    if (possibles[0].promo) { demanderPromotion(de, vers); return true; }
    return jouerCoup(de, vers, null, animer);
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

  function annoncerFin(e) {
    const humainGagne = e.gagnant && (reglages.mode === 'deux' || e.gagnant === reglages.couleur);
    if (e.gagnant) {
      son(humainGagne ? 'victoire' : 'defaite');
      if (humainGagne) confettis();
    } else son('nulle');
  }

  function confettis() {
    if (!prefs.anim) return;
    const boite = el('confettis');
    const couleurs = getComputedStyle(document.documentElement);
    const palette = [couleurs.getPropertyValue('--accent'), couleurs.getPropertyValue('--accent2'), '#ffffff', '#ffd54f', '#ff4d6d'];
    for (let k = 0; k < 120; k++) {
      const i = document.createElement('i');
      i.style.left = Math.random() * 100 + 'vw';
      i.style.background = palette[k % palette.length];
      i.style.setProperty('--dx', (Math.random() * 200 - 100) + 'px');
      i.style.setProperty('--rot', (Math.random() * 1080 - 540) + 'deg');
      i.style.animationDuration = 2 + Math.random() * 2.5 + 's';
      i.style.animationDelay = Math.random() * 0.6 + 's';
      boite.appendChild(i);
    }
    setTimeout(() => { boite.innerHTML = ''; }, 5500);
  }

  // ---------- Affichage ----------
  const caseAffichee = (k) => (retourne ? 63 - k : k);

  function dessiner(coupAnime) {
    const p = actuelle();
    const e = etatActuel();
    const dernier = coups[coups.length - 1];
    const roiEnEchec = e.echec || e.resultat === 'mat' ? p.plateau.indexOf(p.trait + 'K') : -1;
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
      if (indice && (i === indice.de || i === indice.vers)) d.classList.add('indice');

      if (k % 8 === 0) d.insertAdjacentHTML('beforeend', `<span class="coord chiffre">${8 - l}</span>`);
      if (k >= 56) d.insertAdjacentHTML('beforeend', `<span class="coord lettre">${'abcdefgh'[c]}</span>`);

      const x = p.plateau[i];
      if (x) d.insertAdjacentHTML('beforeend', `<span class="piece ${x[0]}">${glyphe(x)}</span>`);
      const cible = cibles.find((m) => m.vers === i);
      if (cible) d.insertAdjacentHTML('beforeend', `<span class="cible${cible.prise ? ' prise' : ''}"></span>`);
      plateauEl.appendChild(d);
    }

    if (coupAnime && prefs.anim) animer(coupAnime);

    el('barre').classList.toggle('retournee', retourne);
    afficherJoueurs();
    afficherStatut();
    afficherCoups();
    afficherPendules();
    el('btn-annuler').disabled = coups.length === 0;
    el('btn-indice').disabled = e.fini || ordiReflechit || !tourHumain();
  }

  // La pièce glisse de sa case de départ jusqu'à sa case d'arrivée
  function animer(m) {
    const glisser = (de, vers) => {
      const a = plateauEl.querySelector(`[data-i="${de}"]`).getBoundingClientRect();
      const caseB = plateauEl.querySelector(`[data-i="${vers}"]`);
      const piece = caseB && caseB.querySelector('.piece');
      if (!piece) return;
      const b = caseB.getBoundingClientRect();
      piece.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
      piece.getBoundingClientRect(); // force le navigateur à placer la pièce au départ
      piece.classList.add('anim');
      piece.style.transform = '';
    };
    glisser(m.de, m.vers);
    if (m.roque === 'K') glisser(m.vers + 1, m.vers - 1);
    if (m.roque === 'Q') glisser(m.vers - 2, m.vers + 1);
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
        prisesPar[M.adverse(couleur)] += glyphe(couleur + t).repeat(Math.max(0, depart[t] - n));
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
        temps: `Temps écoulé ! Les ${NOM_COULEUR[e.gagnant]} gagnent.`,
        tempsNulle: 'Temps écoulé, mais plus assez de pièces pour mater : nulle.',
        pat: 'Pat : partie nulle.',
        '50coups': 'Partie nulle (règle des 50 coups).',
        materiel: 'Partie nulle : plus assez de pièces pour mater.',
        repetition: 'Partie nulle par triple répétition.',
      };
      let t = textes[e.resultat];
      if (e.gagnant && reglages.mode === 'ordi') t += e.gagnant === reglages.couleur ? ' Bravo ! 🎉' : ' Revanche ?';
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
      for (const j of [k, k + 1]) {
        if (!coups[j]) continue;
        const span = document.createElement('span');
        span.textContent = coups[j].san;
        if (j === coups.length - 1) span.className = 'dernier';
        li.appendChild(span);
      }
      liste.appendChild(li);
    }
    liste.scrollTop = liste.scrollHeight;
  }

  // ---------- Pendule ----------
  const format = (ms) => {
    ms = Math.max(0, ms);
    const s = ms / 1000;
    if (s < 20) return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    const t = Math.ceil(s);
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };

  function tempsRestant(couleur) {
    let t = temps[couleur];
    if (penduleTourne() && actuelle().trait === couleur) t -= performance.now() - debutTour;
    return t;
  }

  let dernierTic = -1;
  function afficherPendules() {
    const actif = cadence().active;
    const bas = retourne ? 'b' : 'w';
    for (const [id, couleur] of [['pendule-bas', bas], ['pendule-haut', M.adverse(bas)]]) {
      const e = el(id);
      e.hidden = !actif;
      if (!actif) continue;
      const t = tempsRestant(couleur);
      e.textContent = format(t);
      const sonTour = !etatActuel().fini && actuelle().trait === couleur;
      e.classList.toggle('active', sonTour);
      e.classList.toggle('urgent', sonTour && t < 10000 && coups.length > 0);
    }
  }

  setInterval(() => {
    if (!penduleTourne()) return;
    const trait = actuelle().trait;
    const t = tempsRestant(trait);
    // petit « tic » pendant les 10 dernières secondes, si c'est à toi
    const sec = Math.ceil(t / 1000);
    if (t < 10000 && sec !== dernierTic && tourHumain()) { dernierTic = sec; son('tic'); }
    if (t <= 0) {
      temps[trait] = 0;
      jeton++; ordiReflechit = false;
      const gagnant = M.adverse(trait);
      const restantes = actuelle().plateau.filter((x) => x && x[0] === gagnant && x[1] !== 'K');
      finForcee = restantes.length === 0
        ? { fini: true, resultat: 'tempsNulle' }
        : { fini: true, resultat: 'temps', gagnant };
      annoncerFin(finForcee);
      sauvegarder();
      dessiner();
      return;
    }
    afficherPendules();
  }, 100);

  // ---------- Souris / doigt : cliquer ou glisser ----------
  let glisse = null;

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
      essayer(choisie, i, true);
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
      fantome.style.display = 'none'; // n'apparaît que si on bouge vraiment
      document.body.appendChild(fantome);
      glisse = { de: i, fantome, bouge: false, dejaChoisie, x: ev.clientX, y: ev.clientY };
      try { plateauEl.setPointerCapture(ev.pointerId); } catch (_) { /* pas grave */ }
    } else {
      choisie = -1;
      dessiner();
    }
  });

  plateauEl.addEventListener('pointermove', (ev) => {
    if (!glisse) return;
    if (!glisse.bouge && Math.hypot(ev.clientX - glisse.x, ev.clientY - glisse.y) > 4) {
      glisse.bouge = true;
      glisse.fantome.style.display = '';
      const caseEl = plateauEl.querySelector(`[data-i="${glisse.de}"]`);
      if (caseEl) caseEl.classList.add('depart-glisse');
    }
    glisse.fantome.style.left = ev.clientX + 'px';
    glisse.fantome.style.top = ev.clientY + 'px';
  });

  function finGlisse(ev) {
    if (!glisse) return;
    const { de, fantome, dejaChoisie, bouge } = glisse;
    glisse = null;
    fantome.remove();
    const vers = caseSous(ev.clientX, ev.clientY);
    if (vers >= 0 && vers !== de && essayer(de, vers, false)) return;
    if (vers === de && dejaChoisie && !bouge) choisie = -1; // second clic : désélection
    dessiner();
  }
  plateauEl.addEventListener('pointerup', finGlisse);
  plateauEl.addEventListener('pointercancel', finGlisse);

  // ---------- Boutons ----------
  el('btn-retourner').onclick = () => { retourne = !retourne; sauvegarder(); dessiner(); };

  el('btn-indice').onclick = () => {
    if (etatActuel().fini || !tourHumain()) return;
    el('conseil').hidden = false;
    el('conseil').textContent = '💡 Je cherche un bon coup…';
    demanderAnalyse(true);
  };

  el('btn-annuler').onclick = () => {
    if (!coups.length) return;
    jeton++;
    ordiReflechit = false;
    // contre l'ordinateur : on revient jusqu'à ce que ce soit de nouveau à toi
    const n = reglages.mode === 'ordi' && actuelle().trait === reglages.couleur ? Math.min(2, coups.length) : 1;
    for (let k = 0; k < n; k++) { positions.pop(); coups.pop(); historiqueTemps.pop(); }
    finForcee = null;
    const c = cadence();
    temps = historiqueTemps.length ? { ...historiqueTemps[historiqueTemps.length - 1] } : { w: c.base, b: c.base };
    debutTour = performance.now();
    choisie = -1; indice = null; el('conseil').hidden = true;
    el('promotion').hidden = true; enPromotion = null;
    sauvegarder();
    dessiner();
    demanderAnalyse();
    lancerOrdi();
  };

  const dlg = el('dlg-nouvelle');
  const form = dlg.querySelector('form');
  form.addEventListener('change', () => form.classList.toggle('deux', form.mode.value === 'deux'));
  el('btn-nouvelle').onclick = () => {
    form.mode.value = reglages.mode;
    form.niveau.value = String(reglages.niveau);
    form.cadence.value = reglages.cadence || '0+0';
    form.classList.toggle('deux', reglages.mode === 'deux');
    dlg.showModal();
  };
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'ok') return;
    let couleur = form.couleur.value;
    if (couleur === 'hasard') couleur = Math.random() < 0.5 ? 'w' : 'b';
    nouvellePartie({ mode: form.mode.value, niveau: Number(form.niveau.value), couleur, cadence: form.cadence.value });
  });

  function nouvellePartie(r) {
    jeton++;
    ordiReflechit = false;
    reglages = r;
    positions = [M.depuisFEN(M.FEN_DEPART)];
    coups = [];
    finForcee = null;
    const c = cadence();
    temps = { w: c.base, b: c.base };
    historiqueTemps = [];
    debutTour = performance.now();
    choisie = -1; indice = null; el('conseil').hidden = true;
    retourne = r.mode === 'ordi' && r.couleur === 'b';
    el('promotion').hidden = true; enPromotion = null;
    sauvegarder();
    dessiner();
    demanderAnalyse();
    lancerOrdi();
  }

  // ---------- Sauvegarde (la partie reprend si on ferme la page) ----------
  function sauvegarder() {
    try {
      const t = { w: tempsRestant('w'), b: tempsRestant('b') };
      localStorage.setItem(CLE_PARTIE, JSON.stringify({
        reglages, retourne, finForcee, temps: t, historiqueTemps,
        coups: coups.map(({ de, vers, promo }) => ({ de, vers, promo })),
      }));
    } catch (_) { /* navigation privée : tant pis */ }
  }
  window.addEventListener('pagehide', sauvegarder);

  function restaurer() {
    try {
      const s = JSON.parse(localStorage.getItem(CLE_PARTIE));
      if (!s) return false;
      reglages = { cadence: '0+0', ...s.reglages };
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
      const base = cadence().base;
      temps = s.temps || { w: base, b: base };
      historiqueTemps = s.historiqueTemps || coups.map(() => ({ ...temps }));
      finForcee = s.finForcee || null;
      debutTour = performance.now();
      return true;
    } catch (_) { return false; }
  }

  appliquerPrefs();
  if (restaurer()) { dessiner(); demanderAnalyse(); lancerOrdi(); }
  else nouvellePartie(reglages);
})();
