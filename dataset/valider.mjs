// Vérifie le dataset : format, schéma, prompts identiques à l'application, prénoms, doublons, longueur.
// Utilisation : node dataset/valider.mjs [fichier.jsonl]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const fichier = process.argv[2] || path.join(ICI, "comprendre_facilement_v1.jsonl");
const html = fs.readFileSync(path.join(ICI, "..", "index.html"), "utf8");

// Prompts et liste de prénoms, lus dans l'application
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf("// === DÉBUT PROMPTS"), html.indexOf("// === FIN PROMPTS")) + ";this.P={SYSTEME,SYSTEME_VERIF,SCHEMA,SCHEMA_VERIF,SYSTEME_CORR,SCHEMA_CORR};", ctx);
const prenomsSrc = html.match(/var PRENOMS = new Set\(\("([^"]+)"\)/)[1].split(" ");
const PRENOMS = new Set(prenomsSrc);
const sansAccent = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const { P } = ctx;

const erreurs = [];
const err = (i, m) => { if (erreurs.length < 40) erreurs.push(`ligne ${i + 1} : ${m}`); };
const vus = new Set();
let maxCar = 0, maxId = "";
const stats = { taches: {}, niveaux: {}, verdicts: {} };

function verifierType(obj, schema, chemin, i) {
  if (schema.type === "object") {
    if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return err(i, chemin + " n'est pas un objet");
    const cles = Object.keys(obj);
    for (const k of schema.required) if (!(k in obj)) err(i, chemin + "." + k + " manquant");
    for (const k of cles) if (!schema.properties[k]) err(i, chemin + "." + k + " en trop");
    // l'ordre des clés doit suivre le schéma (le modèle apprend cet ordre)
    if (cles.join(",") !== schema.required.join(",")) err(i, chemin + " : ordre des clés différent du schéma");
    for (const k of cles) if (schema.properties[k]) verifierType(obj[k], schema.properties[k], chemin + "." + k, i);
  } else if (schema.type === "array") {
    if (!Array.isArray(obj)) return err(i, chemin + " n'est pas une liste");
    obj.forEach((x, j) => verifierType(x, schema.items, chemin + "[" + j + "]", i));
  } else if (schema.type === "string") {
    if (typeof obj !== "string") return err(i, chemin + " n'est pas un texte");
    if (schema.enum && !schema.enum.includes(obj)) err(i, chemin + " = « " + obj + " » hors liste");
    if (/[{}]/.test(obj) && /\{\w+\}/.test(obj)) err(i, chemin + " contient un trou non rempli : " + obj);
  }
}

const lignes = fs.readFileSync(fichier, "utf8").split("\n").filter(Boolean);
lignes.forEach((l, i) => {
  let e;
  try { e = JSON.parse(l); } catch { return err(i, "JSON illisible"); }
  if (!Array.isArray(e.messages) || e.messages.length !== 3) return err(i, "il faut 3 messages (system, user, assistant)");
  const [s, u, a] = e.messages;
  if (s.role !== "system" || u.role !== "user" || a.role !== "assistant") err(i, "rôles incorrects");
  const verif = e.tache === "verifier", corr = e.tache === "corriger";
  if (s.content !== (corr ? P.SYSTEME_CORR : verif ? P.SYSTEME_VERIF : P.SYSTEME)) err(i, "prompt système différent de l'application");
  if (vus.has(u.content)) err(i, "doublon de demande");
  vus.add(u.content);
  if (/\{\w+\}/.test(u.content)) err(i, "trou non rempli dans la demande");
  let r;
  try { r = JSON.parse(a.content); } catch { return err(i, "réponse JSON illisible"); }
  verifierType(r, corr ? P.SCHEMA_CORR : verif ? P.SCHEMA_VERIF : P.SCHEMA, "réponse", i);
  if (corr) {
    // Les changements, appliqués au message, doivent redonner exactement le texte corrigé (le sens ne bouge pas)
    let t = u.content.replace(/^<message>\n|\n<\/message>$/g, ""), pos = 0;
    // Les changements sont dans l'ordre du texte : on cherche chaque mot entier après le précédent
    for (const c of r.changements || []) {
      let k = pos;
      while ((k = t.indexOf(c.avant, k)) >= 0 && (/[\p{L}'’-]/u.test(t[k - 1] || "") || /[\p{L}'’-]/u.test(t[k + c.avant.length] || ""))) k++;
      if (k < 0) { err(i, "changement introuvable : " + c.avant); break; }
      t = t.slice(0, k) + c.apres + t.slice(k + c.avant.length); pos = k + c.apres.length;
    }
    if (t !== r.corrige) err(i, "les changements ne redonnent pas le texte corrigé");
  }
  // Prénoms : mot avec majuscule présent dans la liste
  const texte = u.content + " " + a.content;
  for (const m of texte.matchAll(/(?<![\p{L}])(\p{Lu}\p{Ll}+)(?![\p{L}])/gu)) {
    if (PRENOMS.has(sansAccent(m[1]))) err(i, "prénom possible : " + m[1]);
  }
  // Élision fautive au milieu d'un mot (ex. « manqu'un » au lieu de « manque un »)
  for (const m of texte.matchAll(/(\p{L}+)qu'(un|une|il|elle|on)(?!\p{L})/gu)) {
    if (!/^(quel|lors|puis|jus|presqu)$/i.test(m[1]) && !/(quel|lors|puis)$/i.test(m[1])) err(i, "élision fautive : " + m[0]);
  }
  const car = s.content.length + u.content.length + a.content.length;
  if (car > maxCar) { maxCar = car; maxId = e.id; }
  stats.taches[e.tache] = (stats.taches[e.tache] || 0) + 1;
  if (corr) stats.verdicts["corriger:" + (r.changements.length ? "fautes" : "aucune")] = (stats.verdicts["corriger:" + (r.changements.length ? "fautes" : "aucune")] || 0) + 1;
  else if (!verif) stats.niveaux[e.niveau] = (stats.niveaux[e.niveau] || 0) + 1;
  else stats.verdicts[r.verdict] = (stats.verdicts[r.verdict] || 0) + 1;
});

console.log("Fichier :", path.basename(fichier));
console.log("Exemples :", lignes.length, "| demandes uniques :", vus.size);
console.log("Tâches :", stats.taches, "| niveaux :", stats.niveaux, "| verdicts :", stats.verdicts);
console.log("Plus long exemple :", maxId, maxCar, "caractères (≈", Math.round(maxCar / 3.2), "jetons, limite du modèle dans WebLLM : 4096)");
if (erreurs.length) { console.log("\n❌ " + erreurs.length + " problème(s) :\n" + erreurs.join("\n")); process.exit(1); }
console.log("\n✅ Aucun problème trouvé.");
