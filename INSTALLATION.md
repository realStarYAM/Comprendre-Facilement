# Installation — Comprendre Facilement V1

Ce guide couvre les 4 parties : **dataset**, **entraînement**, **conversion WebLLM**, **mise en ligne**.
Chaque partie dit ce qui a été testé, et ce qui ne marche pas encore.

---

## 1. Dataset

```powershell
node dataset/generer.mjs      # crée dataset/comprendre_facilement_v1.jsonl (2300 exemples)
node dataset/valider.mjs      # vérifie tout
```

- 2300 exemples JSONL, tous fictifs : aucune conversation privée, aucun prénom réel.
- 1543 explications (SMS, administratif, expressions, santé, confusions de mots, faits et opinions,
  famille et amis, malentendus, humour et sarcasme), aux niveaux 1, 2 et 3 (« Je n'ai toujours pas compris »).
- 457 vérifications « Ai-je bien compris ? » (oui, en partie, non, incertain).
- 300 corrections « Corriger mon message » : des messages corrects (écrits à la main, ou réponses proposées
  par le dataset) dans lesquels le générateur met 1 à 3 fautes courantes (accents, à/a, où/ou, ça/sa, et/est,
  -é/-er, peux/peut, pluriel, trait d'union, majuscule). La réponse attendue est le message d'origine, mot
  pour mot : le modèle apprend à corriger sans reformuler. Environ 1 sur 6 n'a aucune faute (à recopier tel quel).
- Chaque exemple contient le prompt système **identique** à celui de l'application (lu dans `index.html`),
  la demande au même format, et la réponse JSON au format exact que l'application affiche.
- Données sources lisibles et modifiables dans `dataset/donnees/`. Après une modification : relancer les 2 commandes.

`valider.mjs` vérifie : JSON lisible, clés et ordre du schéma, prompts identiques à l'application,
aucun prénom de la liste de l'application, aucune demande en double, aucun « trou » de modèle non rempli,
aucune élision fautive (« manqu'un »), et pour les corrections : les changements listés, appliqués au message,
redonnent exactement le texte corrigé.

---

## 2. Entraînement

Réglages demandés : LoRA rang 16, alpha 32, 3 époques. Le notebook choisit seul la méthode :

| Machine | Méthode | Testé |
|---|---|---|
| Google Colab, GPU NVIDIA (T4 gratuit, L4, A100) | **QLoRA 4 bits** (bitsandbytes NF4) | ❌ pas testé ici (je ne peux pas lancer Colab) |
| PC Windows, GPU AMD avec ROCm, 24 Go | **LoRA bf16** (pas de 4 bits) | ✅ testé : 411 pas en 70 min (RX 7900 XTX, 2300 exemples), perte de validation finale 0,044 |

**Incompatibilité :** `bitsandbytes` n'existe pas pour ROCm sous Windows. La quantification 4 bits
(QLoRA) est donc impossible sur ce PC. Le modèle tient en bf16 dans 24 Go : on fait un LoRA classique.
Le résultat final est le même type d'adaptateur ; seule la mémoire utilisée pendant l'entraînement change.

### Sur Google Colab

1. Ouvrir `entrainement/Comprendre_Facilement_V1_entrainement.ipynb` dans Colab.
2. Menu *Exécution → Modifier le type d'exécution* → **GPU**.
3. Lancer les cellules une par une. À l'étape 2, importer `dataset/comprendre_facilement_v1.jsonl`
   et cocher Google Drive (l'entraînement reprend au dernier checkpoint si la session se coupe).

### Sur un PC Windows avec GPU AMD (ROCm)

Environnement testé : Windows 11, Radeon RX 7900 XTX (24 Go), Python 3.12, PyTorch 2.9.1 + ROCm 7.2.1.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install --index-url https://repo.radeon.com/rocm/windows/rocm-rel-7.2.1/ torch
.venv\Scripts\python -m pip install transformers==5.27.0 peft==0.22.0 accelerate==1.16.0 datasets==5.2.0 matplotlib ipywidgets
```

Puis, au choix :
- le notebook dans Jupyter / VS Code (mêmes cellules que sur Colab) ;
- ou la ligne de commande :

```powershell
.venv\Scripts\python entrainement\cf_entrainement.py tout --dataset dataset\comprendre_facilement_v1.jsonl --sortie entrainement\sorties
```

Étapes séparées possibles : `materiel`, `test-base`, `entrainer`, `test-apres`, `fusionner`, `convertir`.
Test rapide : ajouter `--pas-max 5`.

Problèmes rencontrés et corrigés dans le code :
- PyTorch ROCm pour Windows n'a pas `torch.distributed` ; le Trainer de transformers 5.27 l'importait quand même. Contourné dans le module.
- Lots de 2 × 1280 jetons : la mémoire du GPU débordait vers la mémoire du PC (500 s par pas). Réglage : lot de 1, accumulation de 16 (même lot effectif de 16) → 10 s par pas.
- Sous ROCm, chaque nouvelle longueur de séquence est lente la première fois : les lots sont arrondis à un multiple de 128 jetons.
- Pendant l'entraînement, fermez les onglets qui utilisent l'aide (le modèle WebLLM prend environ 3,5 Go de mémoire graphique).
- transformers 5 active par défaut des « kernels » du Hub prévus pour CUDA ; sous ROCm le chargement
  restait bloqué. Ils sont désactivés automatiquement sous ROCm et Windows.
- Sous Windows + ROCm, Python peut rester bloqué en quittant et garder la mémoire du GPU.
  La ligne de commande quitte directement à la fin. Si un ancien processus `python.exe` reste ouvert,
  fermez-le (Gestionnaire des tâches) : sinon la mémoire du GPU déborde et tout devient très lent.
- Le chemin du projet contient un espace : ROCm affiche un avertissement `offload-arch.exe` sans conséquence.

### Ce que produit l'entraînement (`sorties/`)

- `checkpoints/` : sauvegardes intermédiaires (reprise automatique) ;
- `adaptateur_lora/` : l'adaptateur LoRA (environ 100 Mo) ;
- `courbe_perte.png`, `historique_perte.json`, `entrainement.json` : suivi ;
- `tests_avant.json`, `tests_apres.json` : comparaison sur 8 messages et 5 corrections fictifs absents du dataset ;
- `modele_fusionne/` : le modèle complet avec LoRA fusionné (bf16, environ 10 Go). Les 60 tenseurs des
  couches à cache K/V partagé, que transformers n'enregistre pas, sont recopiés du modèle de base :
  le dossier a les mêmes 2011 tenseurs que l'original.

### Résultats mesurés (messages fictifs absents du dataset)

| | Avant | Après |
|---|---|---|
| JSON lisible | 4/4 | 8/8 |
| Format exact de l'application | 0/4 | 8/8 |
| « Corriger mon message » : texte corrigé exactement comme attendu | — | 5/5 |

Les corrections testées comprennent un mot absent des règles du dataset (« bibliotheque » → « bibliothèque »),
et un message sans faute, recopié sans changement.

Points forts : abréviations SMS, courriers administratifs, ironie, santé (prudent, renvoie au médecin).
Version 1b (après amélioration du dataset) : « Pas de pression, mais j'ai déjà pris les places » est
maintenant bien compris (« Pas de pression » ne veut pas dire que ce n'est pas important).
Limites constatées : quelques petites suppositions restent (« il faut être disponible à 14 h » pour une
simple proposition) ; parfois « simple » et « sens » disent presque la même chose.
La perte de validation très basse vient surtout de la ressemblance entre les exemples (générés à partir
de modèles) : elle surestime la qualité réelle.

---

## 3. Conversion pour WebLLM (MLC)

Le modèle fusionné est converti au format MLC en `q4f16_1`. La configuration (`mlc-chat-config.json`)
et le tokenizer sont copiés du dépôt WebLLM officiel `mlc-ai/gemma-4-E2B-it-q4f16_1-MLC`, et l'application
réutilise la bibliothèque WebGPU précompilée de WebLLM : l'architecture est la même, seuls les poids changent.

**Incompatibilités constatées (décembre 2026) :**
- **Linux / Colab** : les roues `mlc-llm-nightly` publiées pour Linux (0.26.dev6) ne connaissent pas Gemma 4.
  La conversion sur Colab échoue donc ; le notebook l'affiche clairement.
- **Windows** : la roue `mlc_llm_nightly_cpu-0.26.dev20` connaît Gemma 4, mais la roue TVM
  `mlc_ai_nightly_cpu-0.26.dev529` publiée avec elle **oublie un fichier** : `SPIRV-Tools.dll`.
  Sans lui, `import mlc_llm` échoue avec `module 'tvm.ir._ffi_api' has no attribute 'RegisterOpAttr'`.
  Avec ce fichier ajouté (voir ci-dessous), tout fonctionne. Il faut aussi `pip install psutil`.

**Testé (décembre 2026)** : conversion en q4f16_1 → 2,64 Go, 86 fichiers. Les 1682 tenseurs ont exactement
les mêmes noms, formes et types que le modèle WebLLM officiel. Le modèle adapté, hébergé en local, se
télécharge, se charge avec la bibliothèque WebGPU précompilée de WebLLM et donne une explication complète
dans l'application (Chrome, RX 7900 XTX), sans erreur.

Installation dans un environnement séparé (pour ne pas toucher au PyTorch ROCm) :

```powershell
py -3.12 -m venv .venv-mlc
.venv-mlc\Scripts\python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.venv-mlc\Scripts\python -m pip install psutil https://github.com/mlc-ai/package/releases/download/v0.9.dev0/mlc_ai_nightly_cpu-0.26.dev529-py3-none-win_amd64.whl https://github.com/mlc-ai/package/releases/download/v0.9.dev0/mlc_llm_nightly_cpu-0.26.dev20-py3-none-win_amd64.whl
```

Ajouter le fichier manquant : télécharger le paquet officiel conda-forge
`https://conda.anaconda.org/conda-forge/win-64/spirv-tools-2026.4-h49e36cd_2.conda` (1,6 Mo), l'ouvrir
(c'est un zip qui contient une archive `.tar.zst`), et copier `Library\bin\SPIRV-Tools.dll` dans
`.venv-mlc\Lib\site-packages\tvm\lib\`. TVM n'utilise que 6 fonctions C de base de ce fichier.

Vérifier :

```powershell
.venv-mlc\Scripts\python -c "from mlc_llm.model import MODELS; print('gemma4' in MODELS)"
```

Puis convertir :

```powershell
.venv-mlc\Scripts\python -m mlc_llm convert_weight entrainement\sorties\modele_fusionne --quantization q4f16_1 --device cpu -o entrainement\sorties\comprendre-facilement-v1-q4f16_1-MLC
```

et copier dans ce dossier `mlc-chat-config.json`, `tokenizer.json` et `tokenizer_config.json` depuis
https://huggingface.co/mlc-ai/gemma-4-E2B-it-q4f16_1-MLC (la fonction `convertir_mlc()` du module le fait).

---

## 4. Mise en ligne de l'application

Hébergement statique **HTTPS** (GitHub Pages, Netlify, Cloudflare Pages…). Déposer :

- `index.html`
- `sw.js` (mode hors ligne)
- `modele-perso.json` (seulement pour le modèle adapté)

### Activer le modèle adapté

Le modèle de cette version est publié en public (aucune clé nécessaire pour le télécharger) :
https://huggingface.co/adelwolf5/comprendre-facilement-v1-q4f16_1-MLC — `modele-perso.json` pointe déjà dessus.

1. Publier le dossier `comprendre-facilement-v1-q4f16_1-MLC` sur Hugging Face (cellule 8 du notebook,
   avec votre propre jeton), **ou** l'héberger vous-même.
2. Copier `modele-perso.exemple.json` en `modele-perso.json` et mettre l'adresse :

```json
{ "nom": "Comprendre Facilement V1", "f16": "https://huggingface.co/VOTRE-COMPTE/comprendre-facilement-v1-q4f16_1-MLC", "f32": "", "taille_go": 2.8 }
```

- Hébergement maison : WebLLM ajoute `resolve/main/` aux adresses. Mettez les fichiers dans
  `.../comprendre-facilement-v1-q4f16_1-MLC/resolve/main/` et donnez l'adresse sans `resolve/main/`.
  Pour tester en local : `modeles/comprendre-facilement-v1-q4f16_1-MLC/resolve/main/` et `"f16": "modeles/comprendre-facilement-v1-q4f16_1-MLC"`.
- `f32` : version pour les cartes graphiques sans `shader-f16`. Si elle est vide, ces appareils utilisent
  le modèle de base Gemma 4 (`q4f32_1`), et l'écran l'indique.
- Si le modèle adapté ne se charge pas, l'application le dit et utilise le modèle de base. Elle affiche
  toujours le nom du modèle utilisé.

Sans `modele-perso.json`, l'application utilise le modèle de base Gemma 4 E2B, comme avant.

### Fonctions de l'application et ce qu'elles demandent

| Fonction | Fonctionne hors ligne | Demande |
|---|---|---|
| Explication, « Je n'ai toujours pas compris », « Ai-je bien compris ? », « Corriger mon message » | ✅ après le 1er téléchargement | WebGPU |
| Lire une capture d'écran (Tesseract.js 7, français) | ✅ après la 1re utilisation | rien de spécial ; la 1re fois, environ 15 Mo |
| Historique | ✅ | — |

Appareils : WebGPU est disponible dans Chrome et Edge récents (Windows, macOS, Android), et dans Safari
sur iOS / iPadOS 26 et plus. Il faut environ 3,5 Go de mémoire graphique libre et 3 Go de stockage.
Sur les appareils plus faibles, la page explique pourquoi l'aide ne peut pas tourner.

### Politique de sécurité (CSP), si vous en ajoutez une

Autoriser : `cdn.jsdelivr.net` (WebLLM, Tesseract, données françaises), `huggingface.co` et
`*.hf.co` (poids), `raw.githubusercontent.com` (bibliothèque WebGPU), `'wasm-unsafe-eval'`, `blob:` (workers).

---

## Limites connues

- Gemma 4 E2B est un petit modèle : il peut se tromper, même après l'entraînement. L'application le dit.
- Contexte de 4096 jetons dans WebLLM : messages limités à 2500 caractères.
- Santé : l'application ne présente pas une information médicale incertaine comme un fait et renvoie
  vers un médecin ou un pharmacien.
- La lecture d'image peut se tromper (accents, emojis, heure, nom du contact) : le texte lu est à relire.
