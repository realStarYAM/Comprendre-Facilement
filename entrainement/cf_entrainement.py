"""Comprendre Facilement V1 — entraînement LoRA / QLoRA de Gemma 4 E2B Instruct.

Utilisé par le notebook (Colab ou Jupyter local) et en ligne de commande :

    python cf_entrainement.py materiel
    python cf_entrainement.py tout --dataset ../dataset/comprendre_facilement_v1.jsonl
    python cf_entrainement.py entrainer --pas-max 5        (test rapide)

Étapes : détection du matériel -> test du modèle de base -> entraînement -> test après
-> fusion LoRA -> conversion MLC (WebLLM) -> préparation Hugging Face.

Choix automatique de la méthode :
- GPU NVIDIA (Colab) avec bitsandbytes : QLoRA (modèle de base chargé en 4 bits NF4).
- GPU AMD ROCm sous Windows : bitsandbytes n'existe pas -> LoRA en bf16 (le modèle tient
  dans 24 Go). Ce n'est PAS du QLoRA : le programme le dit clairement.
"""
from __future__ import annotations

import argparse
import gc
import json
import math
import os
import platform
import random
import shutil
import subprocess
import sys
import time
from dataclasses import asdict, dataclass

MODELE_BASE = "google/gemma-4-E2B-it"
# Dépôt WebLLM officiel du même modèle : on réutilise sa configuration (mlc-chat-config.json),
# ce qui garantit la compatibilité avec la bibliothèque WebGPU précompilée de WebLLM.
DEPOT_MLC_OFFICIEL = "mlc-ai/gemma-4-E2B-it-q4f16_1-MLC"
CIBLES_LORA = r".*language_model\.layers\.\d+\.(self_attn\.(q_proj|k_proj|v_proj|o_proj)|mlp\.(gate_proj|up_proj|down_proj))"
CLES_EXPLIQUER = ["simple", "idees", "ton", "mots", "sens", "non_dit", "malentendus", "exemples", "reponse"]
CLES_VERIFIER = ["verdict", "explication", "correction", "question"]

# Messages fictifs, absents du dataset, pour comparer avant / après.
MESSAGES_TEST = [
    ("sms", "Slt, jsp si je pourrai venir ce soir, je te redis ça tt à l'heure"),
    ("travail", "Merci de bien vouloir me transmettre le compte rendu d'ici jeudi midi, faute de quoi je ne pourrai pas le présenter."),
    ("administration", "Votre dossier est incomplet. Veuillez nous faire parvenir une attestation de votre employeur sous quinzaine."),
    ("ami", "Génial, encore une réunion qui aurait pu être un mail 🙃"),
    ("famille", "On verra bien. Comme d'hab, c'est moi qui ferai tout."),
    ("sante", "Résultats : glycémie à jeun légèrement au-dessus des valeurs de référence. À recontrôler dans 3 mois."),
    ("ami", "T'es chaud pour un ciné demain ? Pas de pression hein, mais j'ai déjà pris les places 😅"),
    ("travail", "Petit point rapide à 14h ? Rien de grave, juste pour caler la suite."),
]
# « Corriger mon message » : messages fictifs absents du dataset (avec fautes -> texte corrigé attendu).
CLES_CORRIGER = ["corrige", "changements", "remarque"]
CORRECTIONS_TEST = [
    ("bonjour, je voudrais savoir si la bibliotheque est ouverte samedi.",
     "Bonjour, je voudrais savoir si la bibliothèque est ouverte samedi."),
    ("Je peut passer chercher le colis a 17 h ?", "Je peux passer chercher le colis à 17 h ?"),
    ("Merci pour les fleur, elles sont très belles.", "Merci pour les fleurs, elles sont très belles."),
    ("J'ai oublier mes lunettes chez toi hier soir.", "J'ai oublié mes lunettes chez toi hier soir."),
    ("Le magasin ferme à 19 h. On se retrouve devant l'entrée.", "Le magasin ferme à 19 h. On se retrouve devant l'entrée."),
]
NOMS_CONTEXTE = {"sms": "SMS", "travail": "travail", "administration": "administration", "ami": "ami",
                 "famille": "famille", "sante": "santé"}


@dataclass
class Config:
    modele: str = MODELE_BASE
    dataset: str = "comprendre_facilement_v1.jsonl"
    sortie: str = "sorties"
    rang: int = 16
    alpha: int = 32
    dropout: float = 0.05
    epoques: float = 3.0
    lr: float = 2e-4
    lot: int = 1
    accumulation: int = 16
    longueur_max: int = 2048
    part_validation: float = 0.05
    quantif_4bit: str = "auto"  # "auto", "oui", "non"
    pas_max: int = -1           # > 0 : arrêt après ce nombre de pas (test rapide)
    pas_sauvegarde: int = 50
    nb_tests: int = 8
    graine: int = 42

    @property
    def dossier_checkpoints(self): return os.path.join(self.sortie, "checkpoints")
    @property
    def dossier_adaptateur(self): return os.path.join(self.sortie, "adaptateur_lora")
    @property
    def dossier_fusionne(self): return os.path.join(self.sortie, "modele_fusionne")
    @property
    def dossier_mlc(self): return os.path.join(self.sortie, "comprendre-facilement-v1-q4f16_1-MLC")


def dire(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------- matériel
def detecter_materiel() -> dict:
    """Décrit le GPU et choisit QLoRA (4 bits) ou LoRA bf16, sans rien supposer."""
    import torch
    m = {"systeme": platform.system(), "python": platform.python_version(), "torch": torch.__version__,
         "rocm": torch.version.hip, "cuda": torch.version.cuda, "gpu": None, "vram_go": 0.0,
         "bf16": False, "bitsandbytes": False, "methode": None, "avertissements": []}
    if not torch.cuda.is_available():
        m["avertissements"].append("Aucun GPU utilisable par PyTorch. L'entraînement sur processeur serait beaucoup trop lent.")
        return m
    p = torch.cuda.get_device_properties(0)
    m["gpu"], m["vram_go"] = p.name, round(p.total_memory / 1024**3, 1)
    m["bf16"] = torch.cuda.is_bf16_supported()
    try:
        import bitsandbytes as bnb  # noqa: F401
        lin = bnb.nn.Linear4bit(64, 64, compute_dtype=torch.float16, quant_type="nf4").cuda()
        lin(torch.randn(1, 64, device="cuda", dtype=torch.float16))
        m["bitsandbytes"] = True
    except Exception as e:  # pas installé, ou pas de version pour ce GPU / ce système
        m["avertissements"].append("bitsandbytes indisponible (" + type(e).__name__ + ") : pas de quantification 4 bits possible ici.")
    m["methode"] = "QLoRA 4 bits" if m["bitsandbytes"] else "LoRA bf16" if m["bf16"] else "LoRA fp16"
    if not m["bitsandbytes"] and m["vram_go"] < 20:
        m["avertissements"].append("Sans 4 bits, il faut environ 20 Go de mémoire GPU pour Gemma 4 E2B. Ce GPU en a " + str(m["vram_go"]) + ".")
    return m


def choisir_4bit(cfg: Config, materiel: dict) -> bool:
    if cfg.quantif_4bit == "oui":
        if not materiel["bitsandbytes"]:
            raise RuntimeError("Quantification 4 bits demandée, mais bitsandbytes ne fonctionne pas sur cette machine.")
        return True
    if cfg.quantif_4bit == "non":
        return False
    return materiel["bitsandbytes"]


# ---------------------------------------------------------------- données
def lire_dataset(chemin: str) -> list[dict]:
    with open(chemin, encoding="utf-8") as f:
        lignes = [json.loads(l) for l in f if l.strip()]
    for i, e in enumerate(lignes):
        r = [m["role"] for m in e.get("messages", [])]
        if r != ["system", "user", "assistant"]:
            raise ValueError(f"Ligne {i + 1} : il faut les rôles system, user, assistant (trouvé : {r}).")
        json.loads(e["messages"][2]["content"])  # la réponse doit être du JSON valide
    return lignes


def prompts_systeme(exemples: list[dict]) -> dict:
    """Les prompts système du dataset sont exactement ceux de l'application."""
    s = {}
    for e in exemples:
        s.setdefault(e.get("tache", "expliquer"), e["messages"][0]["content"])
    return s


def construire_demande(message: str, contexte: str | None = None, niveau: int = 1) -> str:
    """Même format que construireDemande() dans index.html (niveau 1, sans prénom)."""
    t = ""
    if contexte in NOMS_CONTEXTE:
        t += "D'où vient le message : " + NOMS_CONTEXTE[contexte] + ".\n"
    t += "Niveau : " + str(niveau) + ".\n"
    return t + "<message>\n" + message + "\n</message>"


def tokeniser(exemples: list[dict], tok, longueur_max: int) -> tuple[list[dict], int]:
    """Perte calculée uniquement sur la réponse (le prompt est masqué avec -100)."""
    sortie, coupes = [], 0
    fin = "<turn|>\n"  # fin de tour Gemma 4 (jeton 106, qui sert aussi d'arrêt)
    for e in exemples:
        prompt = tok.apply_chat_template(e["messages"][:2], tokenize=False, add_generation_prompt=True)
        ids_p = tok(prompt, add_special_tokens=False)["input_ids"]
        ids_r = tok(e["messages"][2]["content"] + fin, add_special_tokens=False)["input_ids"]
        ids = ids_p + ids_r
        etiquettes = [-100] * len(ids_p) + ids_r
        if len(ids) > longueur_max:
            coupes += 1
            ids, etiquettes = ids[:longueur_max], etiquettes[:longueur_max]
        sortie.append({"input_ids": ids, "labels": etiquettes})
    return sortie, coupes


class Assembleur:
    """Complète les lots jusqu'à un multiple de 128 jetons. Sous ROCm, chaque nouvelle longueur de séquence
    déclenche une préparation lente des calculs (mesuré : 25 s au lieu de 0,7 s par lot). Avec des longueurs
    arrondies, il n'y a qu'une dizaine de formes différentes, préparées une seule fois."""
    def __init__(self, pad_id, multiple=128): self.pad_id, self.multiple = pad_id, multiple

    def __call__(self, lot):
        import torch
        n = max(len(x["input_ids"]) for x in lot)
        n = -(-n // self.multiple) * self.multiple
        ids = [x["input_ids"] + [self.pad_id] * (n - len(x["input_ids"])) for x in lot]
        lab = [x["labels"] + [-100] * (n - len(x["labels"])) for x in lot]
        att = [[1] * len(x["input_ids"]) + [0] * (n - len(x["input_ids"])) for x in lot]
        return {"input_ids": torch.tensor(ids), "labels": torch.tensor(lab), "attention_mask": torch.tensor(att)}


# ---------------------------------------------------------------- modèle
def options_kernels() -> dict:
    """transformers 5 active par défaut les « kernels » du Hub (compilés pour CUDA). Sous ROCm / Windows,
    ils ne sont pas prévus et bloquaient le chargement : on les désactive."""
    import torch
    return {"use_kernels": False} if (torch.version.hip or platform.system() == "Windows") else {}


def charger_modele(cfg: Config, materiel: dict, en_4bit: bool):
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer
    tok = AutoTokenizer.from_pretrained(cfg.modele)
    dtype = torch.bfloat16 if materiel["bf16"] else torch.float16
    kw = {"dtype": dtype, "device_map": {"": 0}, **options_kernels()}
    if en_4bit:
        from transformers import BitsAndBytesConfig
        kw["quantization_config"] = BitsAndBytesConfig(
            load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
            bnb_4bit_compute_dtype=dtype,
            # On ne quantifie que la partie texte : vision, audio et sortie restent intactes.
            llm_int8_skip_modules=["vision_tower", "audio_tower", "embed_vision", "embed_audio", "lm_head"])
    dire(f"Chargement de {cfg.modele} ({'4 bits NF4' if en_4bit else str(dtype).replace('torch.', '')})…")
    modele = AutoModelForCausalLM.from_pretrained(cfg.modele, **kw)
    modele.config.use_cache = False
    return modele, tok


def ajouter_lora(modele, cfg: Config, en_4bit: bool):
    import torch
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    if en_4bit:
        modele = prepare_model_for_kbit_training(modele, use_gradient_checkpointing=True,
                                                 gradient_checkpointing_kwargs={"use_reentrant": False})
    else:
        modele.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
        modele.enable_input_require_grads()
    lc = LoraConfig(r=cfg.rang, lora_alpha=cfg.alpha, lora_dropout=cfg.dropout, bias="none",
                    target_modules=CIBLES_LORA, task_type="CAUSAL_LM")
    modele = get_peft_model(modele, lc)
    for p in modele.parameters():  # poids LoRA en float32 : stable, et compatible fp16 (T4)
        if p.requires_grad:
            p.data = p.data.float()
    entr = sum(p.numel() for p in modele.parameters() if p.requires_grad)
    tot = sum(p.numel() for p in modele.parameters())
    dire(f"LoRA : rang {cfg.rang}, alpha {cfg.alpha}. Paramètres entraînés : {entr / 1e6:.1f} M sur {tot / 1e9:.2f} G ({100 * entr / tot:.2f} %).")
    return modele


def liberer(*objets):
    import torch
    for o in objets:
        del o
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()


# ---------------------------------------------------------------- tests avant / après
def extraire_json(texte: str):
    a, b = texte.find("{"), texte.rfind("}")
    if a < 0 or b <= a:
        return None
    try:
        return json.loads(texte[a:b + 1])
    except json.JSONDecodeError:
        return None


def tester(modele, tok, systeme: str, nb: int = 8, max_jetons: int = 1200, systeme_corr: str | None = None) -> list[dict]:
    """Génère une explication pour chaque message de test et vérifie le format attendu par l'application."""
    import torch
    modele.eval()
    ancien_cache = modele.config.use_cache
    modele.config.use_cache = True
    resultats = []
    for contexte, message in MESSAGES_TEST[:nb]:
        msgs = [{"role": "system", "content": systeme}, {"role": "user", "content": construire_demande(message, contexte)}]
        prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
        ids = tok(prompt, add_special_tokens=False, return_tensors="pt").to(modele.device)
        t0 = time.time()
        with torch.no_grad():
            out = modele.generate(**ids, max_new_tokens=max_jetons, do_sample=False, use_cache=True)
        texte = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
        obj = extraire_json(texte)
        cles_ok = isinstance(obj, dict) and list(obj.keys()) == CLES_EXPLIQUER
        resultats.append({"message": message, "json_valide": obj is not None, "format_ok": cles_ok,
                          "secondes": round(time.time() - t0, 1), "reponse": obj if obj is not None else texte[:600]})
        dire(f"  [{'OK ' if cles_ok else 'JSON' if obj else '✗  '}] {message[:60]}  ({resultats[-1]['secondes']} s)")
    # « Corriger mon message » : le texte corrigé doit être exactement celui attendu (aucun changement de sens)
    for message, attendu in (CORRECTIONS_TEST if systeme_corr else []):
        msgs = [{"role": "system", "content": systeme_corr}, {"role": "user", "content": "<message>\n" + message + "\n</message>"}]
        prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
        ids = tok(prompt, add_special_tokens=False, return_tensors="pt").to(modele.device)
        t0 = time.time()
        with torch.no_grad():
            out = modele.generate(**ids, max_new_tokens=500, do_sample=False, use_cache=True)
        texte = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
        obj = extraire_json(texte)
        cles_ok = isinstance(obj, dict) and list(obj.keys()) == CLES_CORRIGER
        exact = cles_ok and obj.get("corrige") == attendu
        resultats.append({"tache": "corriger", "message": message, "attendu": attendu, "json_valide": obj is not None,
                          "format_ok": cles_ok, "correction_exacte": exact, "secondes": round(time.time() - t0, 1),
                          "reponse": obj if obj is not None else texte[:600]})
        dire(f"  [{'OK ' if exact else 'FMT' if cles_ok else '✗  '}] corriger : {message[:52]}  ({resultats[-1]['secondes']} s)")
    modele.config.use_cache = ancien_cache
    return resultats


def resume_tests(r: list[dict]) -> str:
    c = [x for x in r if x.get("tache") == "corriger"]
    r = [x for x in r if x.get("tache") != "corriger"]
    n = len(r) or 1
    t = (f"JSON lisible : {sum(x['json_valide'] for x in r)}/{len(r)} · format exact de l'application : "
         f"{sum(x['format_ok'] for x in r)}/{len(r)} ({100 * sum(x['format_ok'] for x in r) // n} %)")
    if c:
        t += (f" · corrections : format {sum(x['format_ok'] for x in c)}/{len(c)}, "
              f"texte corrigé exact {sum(x['correction_exacte'] for x in c)}/{len(c)}")
    return t


# ---------------------------------------------------------------- entraînement
def entrainer(cfg: Config, materiel: dict | None = None, afficher_courbe=None) -> dict:
    """Entraîne l'adaptateur LoRA. Reprend automatiquement au dernier checkpoint s'il existe."""
    import torch
    from transformers import Trainer, TrainerCallback, TrainingArguments

    materiel = materiel or detecter_materiel()
    if not torch.distributed.is_available():
        # PyTorch ROCm pour Windows est compilé sans torch.distributed. Le Trainer de transformers 5.27
        # l'importe quand même pour chercher des « DTensor » (qui n'existent pas sans distributed) : on lui
        # répond directement « aucun ».
        import transformers.trainer as tr
        tr.has_mixed_dtensor = lambda tenseurs: False
    if not materiel["gpu"]:
        raise RuntimeError("Pas de GPU : entraînement impossible ici.")
    en_4bit = choisir_4bit(cfg, materiel)
    random.seed(cfg.graine)
    exemples = lire_dataset(cfg.dataset)
    systemes = prompts_systeme(exemples)
    random.shuffle(exemples)
    n_val = max(1, int(len(exemples) * cfg.part_validation))
    val, train = exemples[:n_val], exemples[n_val:]

    modele, tok = charger_modele(cfg, materiel, en_4bit)
    jeu_train, coupes = tokeniser(train, tok, cfg.longueur_max)
    jeu_val, _ = tokeniser(val, tok, cfg.longueur_max)
    longueurs = sorted(len(x["input_ids"]) for x in jeu_train)
    dire(f"Exemples : {len(jeu_train)} entraînement, {len(jeu_val)} validation. "
         f"Jetons par exemple : médiane {longueurs[len(longueurs) // 2]}, max {longueurs[-1]}. Coupés : {coupes}.")

    modele = ajouter_lora(modele, cfg, en_4bit)
    pas_par_epoque = math.ceil(len(jeu_train) / (cfg.lot * cfg.accumulation))
    total = cfg.pas_max if cfg.pas_max > 0 else math.ceil(pas_par_epoque * cfg.epoques)
    historique = {"pas": [], "perte": [], "pas_val": [], "perte_val": []}

    class Courbe(TrainerCallback):
        def on_log(self, args, state, control, logs=None, **kw):
            logs = logs or {}
            if "loss" in logs:
                historique["pas"].append(state.global_step); historique["perte"].append(logs["loss"])
            if "eval_loss" in logs:
                historique["pas_val"].append(state.global_step); historique["perte_val"].append(logs["eval_loss"])
            if afficher_courbe:
                afficher_courbe(historique, state.global_step, total)
            elif "loss" in logs or "eval_loss" in logs:
                dire(f"pas {state.global_step}/{total} · " + " · ".join(f"{k} {v:.4f}" for k, v in logs.items()
                                                                         if isinstance(v, float) and "loss" in k))

    args = TrainingArguments(
        output_dir=cfg.dossier_checkpoints, num_train_epochs=cfg.epoques, max_steps=cfg.pas_max,
        per_device_train_batch_size=cfg.lot, per_device_eval_batch_size=cfg.lot,
        gradient_accumulation_steps=cfg.accumulation, learning_rate=cfg.lr, lr_scheduler_type="cosine",
        warmup_steps=max(1, int(0.03 * total)), weight_decay=0.0, max_grad_norm=1.0,
        logging_steps=max(1, min(5, total // 10 or 1)), eval_strategy="steps",
        eval_steps=max(1, min(25, total // 4 or 1)), save_strategy="steps", save_steps=cfg.pas_sauvegarde,
        save_total_limit=3, bf16=materiel["bf16"], fp16=not materiel["bf16"],
        optim="paged_adamw_8bit" if en_4bit else "adamw_torch", report_to="none",
        remove_unused_columns=False, dataloader_num_workers=0, seed=cfg.graine,
        train_sampling_strategy="group_by_length")  # lots de longueurs proches : moins de remplissage
    trainer = Trainer(model=modele, args=args, train_dataset=jeu_train, eval_dataset=jeu_val,
                      data_collator=Assembleur(tok.pad_token_id), callbacks=[Courbe()])
    reprise = None
    if os.path.isdir(cfg.dossier_checkpoints) and any(d.startswith("checkpoint-") for d in os.listdir(cfg.dossier_checkpoints)):
        reprise = True
        dire("Checkpoint trouvé : reprise de l'entraînement là où il s'était arrêté.")
    dire(f"Méthode : {'QLoRA 4 bits' if en_4bit else 'LoRA ' + ('bf16' if materiel['bf16'] else 'fp16')} · "
         f"{total} pas ({cfg.epoques} époques, lot effectif {cfg.lot * cfg.accumulation}).")
    t0 = time.time()
    trainer.train(resume_from_checkpoint=reprise)
    duree = time.time() - t0

    os.makedirs(cfg.sortie, exist_ok=True)
    modele.save_pretrained(cfg.dossier_adaptateur)
    tok.save_pretrained(cfg.dossier_adaptateur)
    with open(os.path.join(cfg.sortie, "historique_perte.json"), "w", encoding="utf-8") as f:
        json.dump(historique, f)
    sauver_courbe(historique, os.path.join(cfg.sortie, "courbe_perte.png"))
    infos = {"methode": "QLoRA 4 bits" if en_4bit else "LoRA (sans quantification)", "materiel": materiel,
             "config": asdict(cfg), "duree_minutes": round(duree / 60, 1), "pas": total,
             "perte_finale": historique["perte"][-1] if historique["perte"] else None,
             "perte_val_finale": historique["perte_val"][-1] if historique["perte_val"] else None}
    with open(os.path.join(cfg.sortie, "entrainement.json"), "w", encoding="utf-8") as f:
        json.dump(infos, f, ensure_ascii=False, indent=1)
    dire(f"Terminé en {infos['duree_minutes']} min. Adaptateur : {cfg.dossier_adaptateur}")
    return {"modele": modele, "tok": tok, "systemes": systemes, "infos": infos, "historique": historique}


def sauver_courbe(h: dict, chemin: str):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(8, 4))
    dessiner_courbe(ax, h)
    fig.tight_layout(); fig.savefig(chemin, dpi=110); plt.close(fig)


def dessiner_courbe(ax, h: dict):
    ax.plot(h["pas"], h["perte"], label="entraînement", color="#0a84ff")
    if h["pas_val"]:
        ax.plot(h["pas_val"], h["perte_val"], "o-", label="validation", color="#ff9f0a")
    ax.set_xlabel("pas"); ax.set_ylabel("perte (loss)"); ax.grid(alpha=0.3); ax.legend()


# ---------------------------------------------------------------- fusion
def fusionner(cfg: Config) -> str:
    """Recharge le modèle de base en bf16 (jamais en 4 bits) et y fusionne l'adaptateur LoRA."""
    import torch
    from huggingface_hub import snapshot_download
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer
    dire("Fusion : chargement du modèle de base en bf16…")
    vram = torch.cuda.get_device_properties(0).total_memory / 1024**3 if torch.cuda.is_available() else 0
    base = AutoModelForCausalLM.from_pretrained(cfg.modele, dtype=torch.bfloat16,
                                                device_map={"": 0} if vram >= 14 else {"": "cpu"}, **options_kernels())
    fusion = PeftModel.from_pretrained(base, cfg.dossier_adaptateur).merge_and_unload()
    fusion.config.use_cache = True
    os.makedirs(cfg.dossier_fusionne, exist_ok=True)
    fusion.save_pretrained(cfg.dossier_fusionne, max_shard_size="2GB")
    AutoTokenizer.from_pretrained(cfg.dossier_adaptateur).save_pretrained(cfg.dossier_fusionne)
    # Fichiers annexes du modèle d'origine (processeur, modèle de conversation…) s'ils manquent
    src = snapshot_download(cfg.modele, allow_patterns=["*.json", "*.jinja"])
    for nom in os.listdir(src):
        if nom.endswith((".json", ".jinja")) and not os.path.exists(os.path.join(cfg.dossier_fusionne, nom)):
            shutil.copy(os.path.join(src, nom), cfg.dossier_fusionne)
    liberer(base, fusion)
    completer_cles(cfg.modele, cfg.dossier_fusionne)
    dire(f"Modèle fusionné : {cfg.dossier_fusionne}")
    return cfg.dossier_fusionne


def completer_cles(modele_base: str, dossier: str) -> int:
    """Gemma 4 E2B partage le cache K/V entre ses dernières couches : transformers ne charge pas leurs
    k_proj / v_proj / k_norm, donc save_pretrained ne les écrit pas (60 tenseurs). Le fichier d'origine
    les contient, et les outils de conversion peuvent les attendre. Ils ne sont pas utilisés et pas
    entraînés : on les recopie tels quels depuis le modèle de base."""
    import glob
    from huggingface_hub import snapshot_download
    from safetensors import safe_open
    from safetensors.torch import save_file
    src = snapshot_download(modele_base, allow_patterns=["*.safetensors", "*.json"])
    index_chemin = os.path.join(dossier, "model.safetensors.index.json")
    index = json.load(open(index_chemin, encoding="utf-8"))
    presentes = set(index["weight_map"])
    manquants = {}
    for f in glob.glob(os.path.join(src, "*.safetensors")):
        with safe_open(f, "pt") as h:
            for k in h.keys():
                if k not in presentes:
                    manquants[k] = h.get_tensor(k).contiguous()
    if not manquants:
        return 0
    nom = "model-cles-partagees.safetensors"
    save_file(manquants, os.path.join(dossier, nom), metadata={"format": "pt"})
    for k in manquants:
        index["weight_map"][k] = nom
    json.dump(index, open(index_chemin, "w", encoding="utf-8"), indent=2)
    dire(f"{len(manquants)} tenseurs non utilisés (couches à cache K/V partagé) recopiés du modèle de base.")
    return len(manquants)


# ---------------------------------------------------------------- conversion MLC / WebLLM
ROUES_MLC_WINDOWS = [
    "https://github.com/mlc-ai/package/releases/download/v0.9.dev0/mlc_ai_nightly_cpu-0.26.dev529-py3-none-win_amd64.whl",
    "https://github.com/mlc-ai/package/releases/download/v0.9.dev0/mlc_llm_nightly_cpu-0.26.dev20-py3-none-win_amd64.whl",
]


def mlc_disponible() -> tuple[bool, str]:
    """Vérifie que mlc_llm est installé ET qu'il connaît l'architecture Gemma 4."""
    try:
        out = subprocess.run([sys.executable, "-c",
                              "from mlc_llm.model import MODELS; print('gemma4' in MODELS)"],
                             capture_output=True, text=True, timeout=300)
    except Exception as e:
        return False, f"mlc_llm ne démarre pas : {e}"
    if out.returncode != 0:
        return False, "mlc_llm n'est pas installé (ou ne démarre pas) : " + (out.stderr.strip().splitlines() or ["?"])[-1]
    if "True" not in out.stdout:
        return False, "La version installée de mlc_llm ne connaît pas Gemma 4."
    return True, "mlc_llm prêt (Gemma 4 pris en charge)."


def installer_mlc() -> tuple[bool, str]:
    """Installe les outils MLC. Testé : la roue nightly Windows (0.26.dev20) contient Gemma 4.
    Sous Linux (Colab), les roues publiées au moment de l'écriture ne contiennent pas Gemma 4 :
    on le signale au lieu de faire semblant."""
    ok, msg = mlc_disponible()
    if ok:
        return ok, msg
    if platform.system() == "Windows":
        subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "psutil", *ROUES_MLC_WINDOWS], check=False)
    else:
        subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--pre", "-f", "https://mlc.ai/wheels",
                        "mlc-llm-nightly-cpu", "mlc-ai-nightly-cpu"], check=False)
    return mlc_disponible()


def convertir_mlc(cfg: Config, quantification: str = "q4f16_1") -> str:
    """Convertit les poids fusionnés au format MLC (WebLLM). La bibliothèque WebGPU précompilée
    de WebLLM pour Gemma 4 E2B est réutilisée : seule l'architecture compte, pas les poids."""
    from huggingface_hub import hf_hub_download
    ok, msg = installer_mlc()
    if not ok:
        raise RuntimeError("Conversion MLC impossible sur cette machine : " + msg +
                           "\nSolution testée : faire la conversion sous Windows avec la roue nightly 0.26.dev20 "
                           "(voir INSTALLATION.md), à partir du dossier « modele_fusionne ».")
    dire(msg)
    sortie = cfg.dossier_mlc if quantification == "q4f16_1" else cfg.dossier_mlc.replace("q4f16_1", quantification)
    os.makedirs(sortie, exist_ok=True)
    cmd = [sys.executable, "-m", "mlc_llm", "convert_weight", cfg.dossier_fusionne,
           "--quantization", quantification, "--device", "cpu", "-o", sortie]
    dire("Conversion des poids (" + quantification + ")… cela peut prendre 10 à 30 minutes.")
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    if r.returncode != 0:
        raise RuntimeError("convert_weight a échoué :\n" + r.stdout[-3000:] + r.stderr[-3000:])
    # Configuration et tokenizer identiques au dépôt WebLLM officiel (même architecture, même tokenizer).
    depot = DEPOT_MLC_OFFICIEL.replace("q4f16_1", quantification)
    # mlc-model-manifest.json est indispensable : sans lui, WebLLM refuse la bibliothèque Gemma 4 (« Invalid kv_cache ABI »).
    for nom in ["mlc-chat-config.json", "mlc-model-manifest.json", "tokenizer.json", "tokenizer_config.json"]:
        try:
            shutil.copy(hf_hub_download(depot, nom), os.path.join(sortie, nom))
        except Exception as e:
            dire(f"Attention : {nom} non copié depuis {depot} ({type(e).__name__}).")
    taille = sum(os.path.getsize(os.path.join(sortie, f)) for f in os.listdir(sortie)) / 1024**3
    dire(f"Modèle WebLLM prêt : {sortie} ({taille:.2f} Go)")
    return sortie


# ---------------------------------------------------------------- Hugging Face
FICHE_HF = """---
license: apache-2.0
base_model: google/gemma-4-E2B-it
language: [fr]
library_name: mlc-llm
tags: [web-llm, mlc-llm, lora, accessibilite, facile-a-lire]
---
# Comprendre Facilement V1 ({quantification}, MLC / WebLLM)

Gemma 4 E2B Instruct adapté avec LoRA (rang {rang}, alpha {alpha}, {epoques} époques) pour l'application
« Comprendre Facilement », au format JSON de l'application :

- expliquer un message en français très simple ;
- « Ai-je bien compris ? » : comparer ce que la personne a compris avec le message ;
- « Corriger mon message » : corriger l'orthographe et la grammaire sans changer le sens.

- Méthode d'entraînement : {methode}
- Dataset : {nb_exemples} exemples fictifs (aucune conversation privée, aucun prénom réel).
- Perte finale (validation) : {perte_val}
- Fonctionne dans le navigateur avec WebLLM (WebGPU), avec la bibliothèque précompilée
  `gemma-4-E2B-it-{quantification}` de WebLLM.

Limites : modèle petit, il peut se tromper. Les informations de santé ne remplacent pas un
médecin ou un pharmacien. Ne pas utiliser pour prendre une décision importante sans vérifier.
"""


def preparer_hf(cfg: Config, depot: str, quantification: str = "q4f16_1") -> str:
    """Écrit la fiche du modèle dans le dossier MLC. N'envoie rien : la publication se fait
    seulement quand l'utilisateur lance publier_hf() avec son propre jeton."""
    infos = {}
    p = os.path.join(cfg.sortie, "entrainement.json")
    if os.path.exists(p):
        infos = json.load(open(p, encoding="utf-8"))
    dossier = cfg.dossier_mlc
    os.makedirs(dossier, exist_ok=True)
    with open(os.path.join(dossier, "README.md"), "w", encoding="utf-8") as f:
        f.write(FICHE_HF.format(quantification=quantification, rang=cfg.rang, alpha=cfg.alpha, epoques=cfg.epoques,
                                methode=infos.get("methode", "?"), perte_val=infos.get("perte_val_finale", "?"),
                                nb_exemples=len(lire_dataset(cfg.dataset)) if os.path.exists(cfg.dataset) else "?"))
    dire(f"Dossier prêt pour Hugging Face : {dossier}\nDépôt prévu : {depot}")
    return dossier


def publier_hf(dossier: str, depot: str, jeton: str | None = None, prive: bool = True) -> str:
    """jeton=None : utilise la connexion enregistrée par « hf auth login ». Le jeton n'est jamais écrit
    dans le dossier envoyé. Un dépôt public (prive=False) est nécessaire pour que l'application en ligne
    télécharge le modèle sans clé."""
    from huggingface_hub import HfApi
    api = HfApi(token=jeton)
    api.create_repo(depot, private=prive, exist_ok=True)
    api.upload_folder(folder_path=dossier, repo_id=depot, commit_message="Comprendre Facilement V1")
    url = f"https://huggingface.co/{depot}"
    dire("Publié : " + url)
    return url


# ---------------------------------------------------------------- ligne de commande
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("etape", choices=["materiel", "test-base", "entrainer", "test-apres", "fusionner", "convertir", "tout"])
    for k, v in asdict(Config()).items():
        ap.add_argument("--" + k.replace("_", "-"), type=type(v), default=v)
    a = ap.parse_args()
    cfg = Config(**{k: getattr(a, k) for k in asdict(Config())})
    mat = detecter_materiel()
    dire(json.dumps(mat, ensure_ascii=False, indent=1))
    if a.etape == "materiel":
        return
    prompts = prompts_systeme(lire_dataset(cfg.dataset)) if a.etape in ("test-base", "entrainer", "test-apres", "tout") else {}
    systeme, systeme_corr = prompts.get("expliquer"), prompts.get("corriger")
    os.makedirs(cfg.sortie, exist_ok=True)
    if a.etape in ("test-base", "tout"):
        m, tok = charger_modele(cfg, mat, choisir_4bit(cfg, mat))
        r = tester(m, tok, systeme, cfg.nb_tests, systeme_corr=systeme_corr)
        json.dump(r, open(os.path.join(cfg.sortie, "tests_avant.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        dire("AVANT : " + resume_tests(r))
        liberer(m)
    if a.etape in ("entrainer", "tout"):
        res = entrainer(cfg, mat)
        r = tester(res["modele"], res["tok"], systeme, cfg.nb_tests, systeme_corr=systeme_corr)
        json.dump(r, open(os.path.join(cfg.sortie, "tests_apres.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        dire("APRÈS : " + resume_tests(r))
        liberer(res["modele"])
    if a.etape == "test-apres":
        from peft import PeftModel
        m, tok = charger_modele(cfg, mat, choisir_4bit(cfg, mat))
        m = PeftModel.from_pretrained(m, cfg.dossier_adaptateur)
        r = tester(m, tok, systeme, cfg.nb_tests, systeme_corr=systeme_corr)
        dire("APRÈS : " + resume_tests(r))
    if a.etape in ("fusionner", "tout"):
        fusionner(cfg)
    if a.etape in ("convertir", "tout"):
        convertir_mlc(cfg)


if __name__ == "__main__":
    main()
    # Sous Windows + ROCm, le processus Python peut rester bloqué à la fermeture (pilote GPU) et garder
    # la mémoire de la carte graphique. Tout est déjà enregistré ici : on quitte directement.
    sys.stdout.flush(); sys.stderr.flush()
    os._exit(0)
