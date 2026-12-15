# PaceLab — Understand your performance.

Application web 100 % gratuite pour **calculer, analyser et suivre tes performances en athlétisme** (400 m, 800 m, 1 000 m, 1 500 m, 2 000 m, 3 000 m).

- Site statique : **HTML5 + CSS3 + JavaScript** (aucun framework, aucune compilation obligatoire).
- Graphiques interactifs : **Chart.js** (copie locale dans `assets/vendor/`).
- Données : **LocalStorage** du navigateur (aucun compte, aucun serveur, 0 €).
- Fonctionne **hors ligne** : il suffit d'ouvrir `index.html`.
- Identité visuelle : fond `#0B1020`, cartes `#151E30`, bleu `#438AFF`, turquoise `#35D6BC`. Polices locales : **Manrope** (titres), **Inter** (textes), **Space Grotesk** (chiffres et chronos).

---

## 1. Lancer le projet

### Option A — double-clic (le plus simple)

Ouvre `index.html` dans ton navigateur (Chrome, Edge, Firefox, Safari).
L'application fonctionne sans serveur et sans connexion Internet.

### Option B — serveur local (pour développer)

```sh
bun install      # une seule fois (installe Vite, outil de serveur local)
bun run dev      # ouvre http://127.0.0.1:5173
```

### Lancer les tests automatiques

```sh
bun tests/run-tests.js
```

Les tests vérifient les calculs obligatoires (800 m en 2:04, 1 000 m en 2:50, 1 500 m en 4:30, 3 000 m en 9:30), les validations, l'analyse, le stockage local, les objectifs sportifs et les exports.

---

## 2. Les 6 pages

| Page | Ce qu'elle fait |
| --- | --- |
| **Dashboard** | Accueil personnalisé (bonjour/bonsoir), dernière performance mise en avant, courbe de progression centrale, objectifs sportifs, records personnels cliquables, 5 dernières performances, accès rapides. |
| **Calculateur** | Distance + temps → vitesse moyenne, allure, passages tous les 200 m et 400 m. Simulation d'objectif chronométrique (avec comparaison au record). Comparaison de deux performances. |
| **Performance** | Records personnels par distance, courbe de progression (temps / allure / vitesse), meilleure perf de la saison, comparaison entre deux périodes. |
| **Analyse de course** | Saisie ou modification des temps intermédiaires, temps de chaque portion, portion la plus rapide / la plus lente, régularité (CV), première / seconde moitié, graphique en barres, résumé automatique, comparaison avec une autre course. |
| **Historique** | Liste filtrée par distance et par date, ajout, modification, suppression, export CSV et JSON. |
| **Paramètres** | Pseudonyme, unité d'allure (/km ou /400 m), affichage des centièmes, distance par défaut, export / import JSON, données de démo, suppression des données. |

La navigation se fait par la barre latérale sur ordinateur et par le menu (bouton en haut) sur téléphone et tablette.

---

## 3. Organisation des fichiers

```
index.html                  Structure des 6 pages et des dialogues
assets/
  css/styles.css            Design (sombre, responsive, palette PaceLab)
  js/calc.js                Moteur de calcul (fonctions pures, testables)
  js/analysis.js            Règles d'analyse (courses, comparaisons, périodes)
  js/storage.js             LocalStorage, données de démo, export/import CSV-JSON
  js/charts.js              Habillage des graphiques Chart.js
  js/app.js                 Interface : navigation, rendus, formulaires, événements
  vendor/chart.umd.min.js   Chart.js 4.4.7 (MIT), copie locale
  vendor/fonts/             Manrope, Inter, Space Grotesk (OFL), copies locales
tests/run-tests.js          Tests automatiques (Bun)
package.json                Uniquement pour le serveur local Vite et les tests
```

---

## 4. Moteur de calcul (`calc.js`)

| Calcul | Formule |
| --- | --- |
| Temps lu | `m:ss` ou `m:ss.cc` ou secondes → secondes (arrondi aux centièmes) |
| Vitesse moyenne | `(distance en km) / (temps en heures)` |
| Allure | `temps en secondes / distance en km` |
| Temps d'une portion | `temps cumulé actuel − temps cumulé précédent` |
| Progression | `((ancien temps − nouveau temps) / ancien temps) × 100` |
| Passages | `temps total × distance du passage / distance totale` (allure régulière) |

Conversions en centièmes (entiers) pour les soustractions : pas d'erreur d'arrondi flottant.

### Validations automatiques

- Distance parmi 400, 800, 1 000, 1 500, 2 000, 3 000 m.
- Temps > 0, au plus 2 décimales, secondes entre 0 et 59.
- Cohérence : vitesse entre 1 et 12,5 m/s (temps ni trop rapide, ni trop lent).
- Date réelle et pas dans le futur.
- Passages : multiples de 100 m, strictement croissants, avant l'arrivée, avant le temps final.
- Commentaire : 300 caractères maximum.

### Exemples vérifiés par les tests

| Distance | Temps | Vitesse | Allure | Passage 200 m | Passage 400 m |
| --- | --- | --- | --- | --- | --- |
| 800 m | 2:04 | 23.23 km/h | 2:35/km | 31.00 s | 62.00 s |
| 1 000 m | 2:50 | 21.18 km/h | 2:50/km | 34.00 s | 68.00 s |
| 1 500 m | 4:30 | 20.00 km/h | 3:00/km | 36.00 s | 72.00 s |
| 3 000 m | 9:30 | 18.95 km/h | 3:10/km | 38.00 s | 76.00 s |

---

## 5. Analyse automatique (`analysis.js`)

Tout repose sur des **règles mathématiques** (allure, écarts, écart type, coefficient de variation). **Aucune IA n'est utilisée** et aucune API n'est appelée. Les phrases du « Résumé automatique » sont construites par des règles.

- **Régularité (CV)** : écart type des allures de portion ÷ allure moyenne × 100. Seuils : ≤ 2,5 % très régulier, ≤ 5 % régulier, ≤ 8 % moyennement régulier, sinon irrégulier.
- **Écart max − min** : (allure la plus lente − allure la plus rapide) ÷ allure moyenne × 100.
- **Moitiés de course** : comparaison exacte si un passage tombe au milieu, sinon estimation à allure constante dans la portion concernée (indiqué dans le résumé).
- **Comparaison de courses** : écart de temps, progression (%), comparaison portion par portion si les points de passage sont identiques.
- **Architecture évolutive** : `analyzeRace`, `compareRaces` et `comparePeriods` renvoient des résultats structurés. Un futur assistant IA pourra les utiliser comme contexte sans modifier le moteur.

---

## 6. Données et sauvegarde

Chaque performance contient : `id`, `distance`, `timeSec`, `date`, `type` (`course`, `chrono`, `entrainement`), `splits` (temps intermédiaires cumulés), `comment`, `demo`, `createdAt`, `updatedAt`.

Clés LocalStorage : `pacelab.perfs.v1`, `pacelab.settings.v1` et `pacelab.goals.v1` (objectifs sportifs).

- **Objectifs sportifs** : un chrono cible par distance, avec une échéance facultative. Le suivi compare l'objectif au record et au premier chrono enregistré, uniquement avec des performances réelles (les données de démo ne comptent jamais).
- **Export JSON** : sauvegarde complète (performances + préférences + objectifs), réimportable.
- **Export CSV** : séparateur `;`, encodage UTF-8 avec BOM (compatible Excel / tableur).
- **Import JSON** : valide chaque performance, ignore les doublons d'identifiant, affiche un rapport.
- **Données de démo** : jamais chargées automatiquement. Elles portent `demo: true` et un badge **Démo** partout dans l'interface. Elles se suppriment en un clic (Paramètres ou rechargement).
- En cas de stockage indisponible, l'application ne plante pas : les actions affichent un message clair.

---

## 7. Déployer sur GitHub Pages (gratuit)

Le dépôt Git local est déjà prêt : un commit initial `PaceLab V1 — application complète` existe sur la branche `main`. Il ne reste qu'à l'envoyer sur GitHub.

1. Crée un dépôt **public** sur GitHub, par exemple `pacelab` (sans README, sans `.gitignore`, sans licence : tout est déjà dans le projet).
2. Relie le dépôt local à ton dépôt GitHub et envoie la branche `main` :

```sh
git remote add origin https://github.com/TON-COMPTE/pacelab.git
git push -u origin main
```

3. Dans le dépôt GitHub : **Settings → Pages → Build and deployment → Source : Deploy from a branch → Branch : main / (root) → Save**.
4. L'application est en ligne sur `https://TON-COMPTE.github.io/pacelab/` (les chemins sont relatifs, aucune compilation n'est nécessaire).

> `node_modules/` et le dossier interne `.freebuff/` sont ignorés par `.gitignore` : ils ne seront pas envoyés. Le fichier `.nojekyll` évite que GitHub Pages ne transforme les fichiers du site.

> Le commit initial utilise l'identité locale `PaceLab <pacelab@users.noreply.github.com>`. Pour mettre ton nom sur le commit avant l'envoi :
>
> ```sh
> git config user.name "Ton Nom"
> git config user.email "ton-email@exemple.com"
> git commit --amend --reset-author --no-edit
> ```

---

## 8. Limites de la V1 et évolutions prévues

Non inclus dans la V1 (volontairement) : comptes utilisateurs, synchronisation cloud Supabase, assistant IA conversationnel, import de fichiers sportifs (GPX, FIT), export PDF, connexion Garmin / Strava, comparaison entre athlètes, abonnements Premium.

Points d'accroche déjà prêts :
- `storage.js` isole les accès aux données (remplaçable par Supabase).
- `analysis.js` fournit des résultats structurés (réutilisables par un assistant IA).
- `calc.js` est indépendant de l'interface (réutilisable pour l'import de fichiers).

Budget : **0 €**. Aucune API payante, aucune carte bancaire, aucun service externe.
