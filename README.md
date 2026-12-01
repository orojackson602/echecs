<h1 align="center">♞ Échecs</h1>

<p align="center">
  Un jeu d'échecs complet qui se joue directement dans le navigateur.<br>
  Contre l'ordinateur (3 niveaux) ou à deux sur le même écran, avec pendule, indices, 6 thèmes, sons et animations.
</p>

<p align="center">
  <a href="https://orojackson602.github.io/echecs/"><b>▶ Jouer maintenant</b></a>
</p>

<p align="center">
  <img src="capture.png" width="85%" alt="Capture du jeu d'échecs" />
</p>

---

## Fonctionnalités

- **Toutes les règles des échecs** : roque, prise en passant, promotion (au choix : dame, tour, fou ou cavalier)
- **Fin de partie** : échec et mat, pat, règle des 50 coups, triple répétition, matériel insuffisant
- **Contre l'ordinateur** : niveaux *débutant*, *moyen* et *fort*, en jouant les Blancs, les Noirs ou au hasard
- **À deux** sur le même ordinateur ou téléphone
- **Cliquer ou glisser** les pièces, avec les cases possibles affichées
- **Notation française** des coups (R, D, T, F, C) et liste des coups joués
- **Pièces prises** et avance matérielle affichées
- **Pendule** : de 1 minute (bullet) à 30 minutes (classique), avec ou sans secondes ajoutées à chaque coup ; un « tic » prévient pendant les 10 dernières secondes
- **💡 Indice** : l'ordinateur te propose un bon coup et l'explique (« joue ton cavalier de b1 à c3 »), et te prévient s'il y a un mat
- **Barre d'avantage** : montre en direct qui gagne (+1.0 = les Blancs ont environ un pion d'avance, M3 = mat en 3)
- **6 thèmes** : violet néon, bois classique, vert tournoi, bleu glace, rouge et noir, sable du désert
- **Sons** (fabriqués par le navigateur, sans fichier audio) et **animations** : les pièces glissent, le roi tremble en échec, des confettis quand tu gagnes
- **Annuler** un coup, **retourner** l'échiquier
- **Sauvegarde automatique** : la partie reprend si on ferme la page
- Fonctionne sur **ordinateur et téléphone**, sans rien installer

## Les thèmes

<p align="center"><img src="themes.jpg" width="100%" alt="Les 6 thèmes" /></p>

## Comment ça marche

| Fichier | Rôle |
|---|---|
| `moteur.js` | les règles du jeu et l'intelligence de l'ordinateur |
| `ordi.js` | fait réfléchir l'ordinateur en arrière-plan (*Web Worker*) pour qu'il joue, donne des indices et calcule la barre d'avantage sans figer l'écran |
| `jeu.js` | l'échiquier à l'écran : clics, glisser-déposer, pendule, sons, animations, thèmes, sauvegarde |
| `index.html`, `style.css` | la page et son apparence |

**L'ordinateur** utilise l'algorithme **minimax avec élagage alpha-bêta** : il imagine les coups possibles
plusieurs demi-coups à l'avance, et suppose que son adversaire joue toujours le meilleur coup.
Chaque position est notée selon la valeur des pièces (pion 1, cavalier et fou 3, tour 5, dame 9)
et leur placement (un cavalier au centre vaut mieux qu'un cavalier au bord).
Une recherche de « calme » (*quiescence*) évite qu'il s'arrête au milieu d'un échange de pièces.

| Niveau | Profondeur | Caractère |
|---|---|---|
| Débutant | 1 demi-coup | fait souvent des erreurs |
| Moyen | 2 demi-coups | joue correctement, un peu imprévisible |
| Fort | 4 demi-coups | joue le meilleur coup qu'il trouve |

## Tests

Les règles sont vérifiées avec le test **perft**, la référence des programmeurs d'échecs :
on compte toutes les positions possibles après *n* coups et on compare avec les valeurs connues
(par exemple 197 281 positions après 4 demi-coups depuis le départ).

```sh
node tests/regles.js
```

`tests/robot.html` est un robot qui joue dans la page (clics, glisser, roque, prise en passant, promotion, mat, thèmes, indice, pendule, temps écoulé…)
et affiche le résultat de chaque essai.

## Jouer sur son ordinateur

```sh
git clone https://github.com/orojackson602/echecs.git
cd echecs
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000 dans le navigateur.

## Licence

MIT : libre de l'utiliser, de le modifier et de le partager.

---

<p align="center"><i>Fait par <a href="https://github.com/orojackson602">orojackson602</a></i></p>
