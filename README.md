# Base de QCM — Annales EDN/ECN & CCB Paris

Lecteur d'annales de QCM médicaux, en un seul fichier HTML. Aucune installation, aucun serveur,
aucun compte : tout fonctionne hors ligne dans le navigateur.

## Utilisation

Télécharger le dépôt, puis ouvrir **`annales.html`** (double-clic, ou glisser-déposer dans le navigateur).

> Garder le dossier `config/` à côté du fichier HTML : c'est lui qui contient les images
> (ECG, imageries, photos cliniques). Sans lui le lecteur fonctionne, mais sans illustrations.

## Ce que contient la base

| Corpus | Contenu |
|---|---|
| **Annales EDN/ECN** | 994 dossiers · 1836 questions (EDN 2023-2025, ECN 2023-2024, concours blancs) |
| **CCB Paris** | 714 dossiers · 1350 questions (Déc. 2025, Avr. 2025, Avr. 2026, national 2026) |

Chaque dossier est étiqueté par **matière** (31 spécialités) et par **item EDN**.

## Fonctionnement

**Répondre puis comparer.** On coche ses réponses (elles s'affichent en bleu), puis on ouvre la
correction pour confronter son choix à la solution — vert si juste, rouge si faux.

**Dossiers progressifs.** Dans un DP ou un KFP, les questions se dévoilent une par une
(« Afficher la suite »), comme au concours. Le bouton ↺ efface les réponses et repart de la Q1.

**Correction et notes.** Pour les annales, on saisit soi-même la clé de correction en cliquant sur
les bonnes propositions, et on peut écrire une note sous chaque question. Pour les CCB, le corrigé
officiel est déjà intégré, avec les commentaires pédagogiques et les justifications par proposition.

**Notation.** Sur les concours blancs, la note du dossier est calculée au barème EDN
(QRU 1/0 · QRM selon les discordances 1 / 0,5 / 0,2 / 0 · QRP proportionnelle · QROC et ZAP en
auto-évaluation). Elle n'apparaît qu'une fois le dossier **validé**, pour ne pas dévoiler les
erreurs en cours de route. Même logique pour la matière et l'item, masqués tant qu'on n'a pas validé.

**Navigation.** Filtres par corpus, annale, épreuve, matière, type de question, plus une recherche
plein texte. Tri par annale ou **par item**, en accordéon. Dans la barre latérale, un dossier passe
en jaune quand il est entamé et en vert quand il est validé.

**Copie propre.** Sélectionner un QCM à la souris et copier ne rapporte que l'énoncé et les
propositions : les corrections, justifications et notes personnelles sont retirées automatiquement.

## Données personnelles

Les réponses, corrections et notes sont enregistrées **uniquement dans le navigateur**
(`localStorage`), jamais dans les fichiers du dépôt. Rien n'est envoyé sur Internet.

Les boutons **↓ Export** et **↑ Import** sauvegardent ou rechargent tout ce travail dans un fichier
JSON — utile pour changer de machine ou de navigateur.

> Le `localStorage` est propre à chaque navigateur et à chaque machine. Vider les données de
> navigation efface les corrections : penser à exporter de temps en temps.

## Droits

Les sujets, corrigés et illustrations restent la propriété de leurs auteurs respectifs
(CNG, facultés de médecine, auteurs des concours blancs). Ils sont rassemblés ici à des fins de
révision personnelle. Ce dépôt n'est ni officiel ni affilié à ces organismes.
