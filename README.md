# Comprendre Facilement — V1

Collez un message difficile, ou une capture d'écran. L'application l'explique en français très simple.

L'intelligence artificielle tourne **dans le navigateur**, sur l'appareil :
- aucune clé API, aucun service payant, aucun compte ;
- les messages et les images ne quittent pas l'appareil.

## Ce que fait l'application

- Explication en mots simples, avec des pictogrammes, le ton, les mots difficiles, ce que le message dit
  et ne dit pas, les malentendus possibles, des exemples et une réponse possible.
- **« Je n'ai toujours pas compris »** : une explication encore plus simple (3 niveaux).
- **« Ai-je bien compris ? »** : vous écrivez ce que vous avez compris, l'aide vérifie et corrige.
- **« Corriger mon message »** : corrige l'orthographe et la grammaire de votre message, sans changer le sens.
  Les mots corrigés sont en couleur, chaque correction est expliquée. L'application mesure elle-même
  l'écart entre les deux textes et prévient si la correction a changé trop de choses.
- **Lire une capture d'écran** : le texte de l'image est lu sur l'appareil (Tesseract.js, français).
- Historique local, copie, lecture à voix haute, mode clair / sombre, taille du texte.
- **Hors ligne** : après le premier chargement, la page, les programmes et le modèle restent sur l'appareil.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | toute l'application |
| `sw.js` | mode hors ligne (service worker) |
| `modele-perso.exemple.json` | modèle pour activer le modèle adapté (à copier en `modele-perso.json`) |
| `server.js` | petit serveur local pour tester (`npm start`) |
| `dataset/` | générateur, données sources, validateur et dataset de 2300 exemples |
| `entrainement/` | notebook d'entraînement (Colab ou local) et module Python |
| `INSTALLATION.md` | installation complète : entraînement, conversion, mise en ligne |

## Le modèle

- Par défaut : Google Gemma 4 E2B Instruct via [WebLLM](https://github.com/mlc-ai/web-llm) 0.2.89
  (`gemma-4-E2B-it-q4f16_1-MLC`, ou `q4f32_1` si la carte graphique n'a pas `shader-f16`).
- Modèle adapté « Comprendre Facilement V1 » : activé seulement si `modele-perso.json` existe.
  S'il ne peut pas être chargé, la page le dit et utilise le modèle de base. L'écran indique toujours
  quel modèle est utilisé.

## Tester sur l'ordinateur

```
npm start
```
Puis ouvrir http://localhost:3000. (Ouvrir le fichier avec `file://` ne marche pas.)

## Appareils

- Ordinateur : Chrome ou Edge récent (Windows, macOS, Linux).
- Android : Chrome récent, 6 Go de mémoire (RAM) conseillés.
- iPhone / iPad : Safari, iOS ou iPadOS 26 ou plus. Les appareils récents fonctionnent mieux.

Si WebGPU manque, ou s'il n'y a pas assez de mémoire ou de place, la page l'explique clairement.
Elle n'invente jamais d'explication à la place de l'IA.

Voir `INSTALLATION.md` pour tout le reste.
