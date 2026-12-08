"""Construit Comprendre_Facilement_V1_entrainement.ipynb à partir de cf_entrainement.py.
Le module est inclus dans le notebook : sur Colab, il n'y a qu'un fichier à ouvrir.
Utilisation : python construire_notebook.py"""
import json
import os

ICI = os.path.dirname(os.path.abspath(__file__))
module = open(os.path.join(ICI, "cf_entrainement.py"), encoding="utf-8").read()

cellules = []


def md(texte):
    cellules.append({"cell_type": "markdown", "metadata": {}, "source": texte.strip("\n")})


def code(texte):
    cellules.append({"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": texte.strip("\n")})


md("""
# Comprendre Facilement V1 — entraînement du modèle

Ce notebook adapte **Gemma 4 E2B Instruct** au rôle de « Comprendre Facilement » :
expliquer un message en français très simple, au format exact attendu par l'application.

**Étapes** (lancez les cellules une par une, de haut en bas) :

1. Installation et détection du GPU
2. Réglages et import du dataset
3. Test du modèle **avant** l'entraînement
4. Entraînement LoRA / QLoRA (barre de progression, courbe de perte, checkpoints)
5. Test **après** l'entraînement et comparaison
6. Fusion de l'adaptateur LoRA avec le modèle
7. Conversion au format MLC / WebLLM
8. Préparation de l'envoi sur Hugging Face

**Ce qui marche où (testé)** :

| | Colab (GPU NVIDIA T4/L4/A100) | PC Windows avec GPU AMD (ROCm) |
|---|---|---|
| Entraînement | ✅ QLoRA 4 bits (bitsandbytes) | ✅ LoRA bf16 (pas de 4 bits : bitsandbytes n'existe pas pour ROCm sous Windows) |
| Fusion LoRA | ✅ | ✅ |
| Conversion MLC | ⚠️ les outils MLC pour Linux publiés ne connaissent pas encore Gemma 4 | ✅ roue Windows nightly 0.26.dev20 |

Si la conversion échoue sur Colab, téléchargez le dossier `modele_fusionne` et convertissez-le sur un PC Windows
(voir `INSTALLATION.md`). Le notebook le dit clairement au lieu de faire semblant.
""")

md("## 1. Installation et détection du GPU")
code("""
import os, sys, subprocess
SUR_COLAB = "google.colab" in sys.modules
if SUR_COLAB:
    # Versions vérifiées avec Gemma 4 (décembre 2026)
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "transformers==5.27.0", "peft==0.22.0",
                    "accelerate==1.16.0", "datasets==5.2.0", "bitsandbytes>=0.50", "ipywidgets", "matplotlib"], check=True)
print("Sur Colab :", SUR_COLAB)
""")
code("%%writefile cf_entrainement.py\n" + module)
code("""
import importlib, json, cf_entrainement as cf
importlib.reload(cf)
materiel = cf.detecter_materiel()
print("GPU :", materiel["gpu"], f"({materiel['vram_go']} Go)")
print("PyTorch :", materiel["torch"], "| ROCm :", materiel["rocm"], "| CUDA :", materiel["cuda"])
print("Méthode choisie :", materiel["methode"])
for a in materiel["avertissements"]:
    print("⚠️", a)
""")

md("""
## 2. Réglages et dataset

Valeurs demandées : rang 16, alpha 32, 3 époques, quantification 4 bits (si le GPU le permet).
Cochez **Google Drive** sur Colab pour garder les checkpoints si la session se coupe :
l'entraînement reprend alors tout seul au dernier checkpoint.
""")
code("""
import ipywidgets as w
from IPython.display import display
champ_dataset = w.Text(value="comprendre_facilement_v1.jsonl", description="Dataset", layout=w.Layout(width="520px"))
envoi = w.FileUpload(accept=".jsonl", multiple=False, description="Importer le .jsonl")
drive = w.Checkbox(value=SUR_COLAB, description="Sauvegarder sur Google Drive", disabled=not SUR_COLAB)
rang = w.IntText(value=16, description="Rang LoRA")
alpha = w.IntText(value=32, description="Alpha")
epoques = w.FloatText(value=3, description="Époques")
quantif = w.Dropdown(options=[("Automatique", "auto"), ("4 bits (QLoRA)", "oui"), ("Sans (LoRA)", "non")], value="auto", description="4 bits")
pas_max = w.IntText(value=-1, description="Pas max", tooltip="-1 = entraînement complet. 5 = test rapide.")
display(w.VBox([w.HTML("<b>Dataset</b>"), w.HBox([envoi, champ_dataset]),
                w.HTML("<b>Réglages</b>"), w.HBox([rang, alpha, epoques]), w.HBox([quantif, pas_max]), drive]))
""")
code("""
# Valide les réglages (relancez cette cellule après un changement)
if envoi.value:
    f = envoi.value[0] if isinstance(envoi.value, (list, tuple)) else list(envoi.value.values())[0]
    open(f["name"], "wb").write(bytes(f["content"]))
    champ_dataset.value = f["name"]
sortie = "sorties"
if drive.value:
    from google.colab import drive as gdrive
    gdrive.mount("/content/drive")
    sortie = "/content/drive/MyDrive/comprendre_facilement_v1"
cfg = cf.Config(dataset=champ_dataset.value, sortie=sortie, rang=rang.value, alpha=alpha.value,
                epoques=epoques.value, quantif_4bit=quantif.value, pas_max=pas_max.value)
exemples = cf.lire_dataset(cfg.dataset)
PROMPTS = cf.prompts_systeme(exemples)
SYSTEME, SYSTEME_CORR = PROMPTS["expliquer"], PROMPTS.get("corriger")
print(f"{len(exemples)} exemples lus. Sortie : {cfg.sortie}")
from collections import Counter
print(Counter(e.get("categorie") for e in exemples).most_common())
""")

md("## 3. Test du modèle avant l'entraînement")
code("""
modele, tok = cf.charger_modele(cfg, materiel, cf.choisir_4bit(cfg, materiel))
tests_avant = cf.tester(modele, tok, SYSTEME, cfg.nb_tests, systeme_corr=SYSTEME_CORR)
print("AVANT :", cf.resume_tests(tests_avant))
cf.liberer(modele)
del modele
""")

md("## 4. Entraînement")
code("""
import matplotlib.pyplot as plt
from IPython.display import display, clear_output
zone = w.Output(); display(zone)
def afficher(h, pas, total):
    with zone:
        clear_output(wait=True)
        fig, ax = plt.subplots(figsize=(8, 3.5))
        cf.dessiner_courbe(ax, h)
        ax.set_title(f"Pas {pas} / {total}")
        plt.show()
res = cf.entrainer(cfg, materiel, afficher_courbe=afficher)
print(json.dumps(res["infos"], ensure_ascii=False, indent=1, default=str)[:1500])
""")

md("## 5. Test après l'entraînement et comparaison")
code("""
tests_apres = cf.tester(res["modele"], res["tok"], SYSTEME, cfg.nb_tests, systeme_corr=SYSTEME_CORR)
print("AVANT :", cf.resume_tests(tests_avant))
print("APRÈS :", cf.resume_tests(tests_apres))
for a, b in zip(tests_avant, tests_apres):
    print("\\n" + "═" * 80 + "\\nMESSAGE :", a["message"])
    print("— avant :", json.dumps(a["reponse"], ensure_ascii=False)[:400])
    print("— après :", json.dumps(b["reponse"], ensure_ascii=False)[:700])
json.dump({"avant": tests_avant, "apres": tests_apres}, open(os.path.join(cfg.sortie, "tests.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
cf.liberer(res["modele"])
del res
""")

md("## 6. Fusion LoRA")
code("cf.fusionner(cfg)")

md("""
## 7. Conversion MLC / WebLLM

Produit le dossier `comprendre-facilement-v1-q4f16_1-MLC` (environ 2,8 Go), utilisable par l'application.
La bibliothèque WebGPU précompilée de WebLLM pour Gemma 4 E2B est réutilisée (même architecture).
""")
code("""
try:
    dossier_mlc = cf.convertir_mlc(cfg)
except RuntimeError as e:
    print("❌", e)
""")

md("""
## 8. Préparation Hugging Face

La première cellule prépare seulement le dossier et sa fiche. Rien n'est envoyé.
Pour publier, collez votre jeton Hugging Face (droit « write ») dans la deuxième cellule et lancez-la.
""")
code("""
DEPOT = "votre-compte/comprendre-facilement-v1-q4f16_1-MLC"  # à modifier
cf.preparer_hf(cfg, DEPOT)
""")
code("""
# Publication (facultatif). Le dépôt est privé par défaut.
# from getpass import getpass
# cf.publier_hf(cfg.dossier_mlc, DEPOT, getpass("Jeton Hugging Face : "), prive=True)
""")

nb = {"cells": cellules, "metadata": {"accelerator": "GPU", "colab": {"gpuType": "T4", "provenance": []},
      "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
      "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 5}
for i, c in enumerate(nb["cells"]):
    c["id"] = f"cellule-{i:02d}"
chemin = os.path.join(ICI, "Comprendre_Facilement_V1_entrainement.ipynb")
json.dump(nb, open(chemin, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("Notebook écrit :", chemin, f"({len(cellules)} cellules)")
