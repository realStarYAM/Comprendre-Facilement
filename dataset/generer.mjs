// Génère dataset/comprendre_facilement_v1.jsonl (2000 explications et vérifications + 300 corrections) à partir des données écrites à la main.
// Les prompts (système + demande) sont lus dans index.html : l'entraînement utilise exactement les mêmes textes que l'application.
// Utilisation : node dataset/generer.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { EXPRESSIONS } from "./donnees/expressions.mjs";
import { ABREVIATIONS, JOURS, HEURES, LIEUX, OBJETS, MODELES_SMS } from "./donnees/sms.mjs";
import { ORGANISMES, DOCUMENTS, DATES, MOTS_ADMIN, MODELES_ADMIN, MEDICAMENTS, MODELES_SANTE } from "./donnees/admin_sante.mjs";
import { CONFUSIONS, FAITS, OPINIONS } from "./donnees/confusions_faits.mjs";
import { SCENARIOS } from "./donnees/scenarios.mjs";
import { MESSAGES_CORRECTS, ACCENTS, MOTS_COMPOSES, EXPLICATIONS, REMARQUES, REMARQUES_SANS_FAUTE } from "./donnees/corrections.mjs";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const TOTAL = 2000;            // explications + vérifications
const TOTAL_CORRECTIONS = 300; // « Corriger mon message »

// ---------- Prompts lus dans l'application ----------
export function chargerPrompts() {
  const html = fs.readFileSync(path.join(ICI, "..", "index.html"), "utf8");
  const debut = html.indexOf("// === DÉBUT PROMPTS"), fin = html.indexOf("// === FIN PROMPTS");
  if (debut < 0 || fin < 0) throw new Error("Marqueurs de prompts introuvables dans index.html");
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.slice(debut, fin) + "\n;this.P={SCHEMA,SYSTEME,construireDemande,SCHEMA_VERIF,SYSTEME_VERIF,construireVerif,SCHEMA_CORR,SYSTEME_CORR,construireCorr,NOMS_CONTEXTE};", ctx);
  return ctx.P;
}
const P = chargerPrompts();

// ---------- Hasard reproductible ----------
let graine = 20261208;
function hasard() { graine |= 0; graine = (graine + 0x6d2b79f5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const choisir = (a) => a[Math.floor(hasard() * a.length)];
const melanger = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(hasard() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// ---------- Outils de texte ----------
const majuscule = (s) => s.replace(/(^|\n|[.!?]\s+)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
const minFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const premierePhrase = (s) => (s.match(/^[^.!?]+[.!?]/) || [s])[0].trim();
function remplir(t, v) {
  return t.replace(/\{(\w+)\}/g, (m, k) => {
    if (k in v) return v[k];
    return m;
  });
}
const idees = (s) => s.split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf(" "); return { picto: x.slice(0, i), texte: x.slice(i + 1).trim() }; });
const ton = (s) => { const [picto, mot, explication] = s.split(/[~|]/); return { picto, mot, explication }; };
const lignesCourt = (s) => s.split(/\s*\/\s*|\n/).map((x) => x.trim()).filter(Boolean);

// Résultat dans l'ordre exact du schéma de l'application
function resultat(o) {
  return { simple: o.simple, idees: o.idees, ton: o.ton, mots: o.mots, sens: o.sens, non_dit: o.non_dit || "", malentendus: o.malentendus, exemples: o.exemples, reponse: o.reponse };
}
// Niveaux : 1 = texte normal, 2 = version courte en phrases, 3 = version courte, une idée par ligne
function simplePourNiveau(simple, court, niveau) {
  if (niveau === 1) return simple;
  const l = lignesCourt(court).map((x) => majuscule(x.replace(/[.]?$/, ".")));
  return niveau === 2 ? l.join(" ") : l.join("\n");
}

// ---------- Fabrique d'exemples ----------
const exemples = [];
const dejaVu = new Set();
let compteurId = 0;

function ajouterExplication(categorie, contexte, message, construire, niveaux) {
  // construire(niveau) -> objet résultat. Pour les niveaux 2 et 3, la demande contient l'explication précédente, comme dans l'application.
  let ajoutes = 0;
  for (const niveau of niveaux) {
    const r = construire(niveau);
    const precedent = niveau > 1 ? (construire(niveau - 1).simple + "\n" + construire(niveau - 1).sens) : "";
    const user = P.construireDemande({ message, contexte, niveau, precedent, noms: [] });
    const cle = "E" + user;
    if (dejaVu.has(cle)) continue;
    dejaVu.add(cle);
    exemples.push({ id: "", categorie, tache: "expliquer", niveau, messages: [
      { role: "system", content: P.SYSTEME }, { role: "user", content: user }, { role: "assistant", content: JSON.stringify(resultat(r)) }] });
    ajoutes++;
  }
  return ajoutes;
}

function ajouterVerification(categorie, contexte, message, compris, verdict) {
  const user = P.construireVerif({ message, contexte, compris: compris.texte, noms: [] });
  const cle = "V" + user;
  if (dejaVu.has(cle)) return 0;
  dejaVu.add(cle);
  exemples.push({ id: "", categorie, tache: "verifier", verdict: verdict.verdict, messages: [
    { role: "system", content: P.SYSTEME_VERIF }, { role: "user", content: user },
    { role: "assistant", content: JSON.stringify({ verdict: verdict.verdict, explication: verdict.explication, correction: verdict.correction, question: verdict.question }) }] });
  return 1;
}

// Quatre types de vérification à partir d'une même situation
const verifs = []; // fonctions appelées à la fin pour équilibrer les quantités
function preparerVerification(categorie, contexte, message, d) {
  // d : { simple, sens, piege, question, emotionIncertaine }
  verifs.push((type) => {
    const correct = minFirst(premierePhrase(d.simple));
    if (type === "oui") return ajouterVerification(categorie, contexte, message,
      { texte: choisir(["J'ai compris que ", "Je pense que ", "Si je comprends bien, "]) + correct },
      { verdict: "oui", explication: choisir(["Oui, c'est bien ça.", "Oui, vous avez bien compris.", "C'est exact."]) + " " + d.sens, correction: "", question: "" });
    if (type === "non") return ajouterVerification(categorie, contexte, message,
      { texte: choisir(["J'ai compris que ", "Je crois que ", "Pour moi, "]) + minFirst(d.piege) },
      { verdict: "non", explication: "Ce n'est pas ce que dit le message. C'est une erreur fréquente, elle est normale.", correction: d.simple, question: d.question || "" });
    if (type === "en partie") return ajouterVerification(categorie, contexte, message,
      { texte: "J'ai compris que " + correct.replace(/[.!?]$/, "") + ", et aussi que " + minFirst(d.piege).replace(/[.!?]$/, "") + "." },
      { verdict: "en partie", explication: "Le début est juste. Mais la deuxième partie n'est pas dans le message.", correction: d.simple, question: d.question || "" });
    if (type === "incertain" && d.emotionIncertaine) return ajouterVerification(categorie, contexte, message,
      { texte: choisir(["Je pense que la personne est fâchée contre moi.", "J'ai compris que la personne m'en veut.", "Je crois que la personne ne m'aime pas."]) },
      { verdict: "incertain", explication: "Le message ne permet pas de le savoir. Il ne dit pas ce que la personne ressent envers vous.", correction: d.simple, question: "Est-ce que tout va bien entre nous ?" });
    return 0;
  });
}

const niveauxHasard = () => { const x = hasard(); return x < 0.6 ? [1] : x < 0.85 ? [1, 2] : [1, 2, 3]; };
const contexteHasard = (ctx) => (hasard() < 0.55 ? ctx : "");

// ---------- 1. Expressions ----------
const PREFIXES = ["", "Coucou ! ", "Tu sais quoi ? ", "Bon, ", "Je te raconte : ", "Petite nouvelle : "];
const SUFFIXES = ["", " Bref.", " 😅", " Tu en penses quoi ?", " Bisous.", " On en reparle."];
const lignesExpr = EXPRESSIONS.trim().split("\n").map((l) => l.split("|"));
function genererExpressions(cible) {
  let n = 0, tour = 0;
  while (n < cible && tour < 20) {
    for (const [expr, usage, para, def, emo, piege, nd, ex, rep] of melanger(lignesExpr)) {
      if (n >= cible) break;
      const message = (choisir(PREFIXES) + usage + choisir(SUFFIXES)).trim();
      const ctx = contexteHasard(choisir(["ami", "famille", "travail"]));
      const construire = (niveau) => ({
        simple: simplePourNiveau(para, para.replace(/\. /g, ". / "), niveau),
        idees: [{ picto: emo, texte: def.replace(/\.$/, "") }, { picto: "💬", texte: "Une expression imagée" }],
        ton: { picto: "💬", mot: "familier", explication: "« " + expr + " » est une expression imagée. Il ne faut pas la prendre au pied de la lettre." },
        mots: [{ mot: expr, picto: emo, explication: def }],
        sens: para + " L'expression « " + expr + " » veut dire : " + minFirst(def),
        non_dit: nd,
        malentendus: [{ risque: "Comprendre les mots au pied de la lettre : " + minFirst(piege), question: "Qu'est-ce que tu veux dire par « " + expr + " » ?" }],
        exemples: [ex], reponse: rep });
      n += ajouterExplication("expressions", ctx, message, construire, niveauxHasard());
      preparerVerification("expressions", ctx, message, { simple: para, sens: "L'expression « " + expr + " » veut dire : " + minFirst(def), piege, question: "Qu'est-ce que tu veux dire par « " + expr + " » ?" });
    }
    tour++;
  }
  return n;
}

// ---------- 2. SMS / WhatsApp / Messenger ----------
const ABR = new Map(ABREVIATIONS.trim().split("\n").map((l) => { const [a, f, e, p] = l.split("|"); return [a, { f, e, p }]; }));
const OBJETS_MASC = OBJETS.filter(([m]) => /^mon (chargeur|parapluie|livre|câble)$/.test(m));
function motsSms(message) {
  const vus = [];
  for (const tok of message.toLowerCase().split(/[^\p{L}\p{N}+]+/u)) {
    if (ABR.has(tok) && !vus.find((v) => v.mot === tok) && tok !== "ok") { const a = ABR.get(tok); vus.push({ mot: tok, picto: a.p, explication: "« " + a.f + " ». " + a.e }); }
  }
  return vus.slice(0, 4);
}
function genererSms(cible) {
  let n = 0, essais = 0;
  while (n < cible && essais < cible * 20) {
    essais++;
    const t = choisir(MODELES_SMS);
    const [jm, je] = choisir(JOURS), [hm, he] = choisir(HEURES), [lm, le] = choisir(LIEUX);
    if (/au lieu de 9h/.test(t.m) && hm === "9h") continue; // « 9 h au lieu de 9 h » n'a pas de sens
    const [om, oe] = (/perdu/.test(t.m) ? choisir(OBJETS_MASC) : choisir(OBJETS));
    const v = { j: jm, h: hm, l: lm, o: om, J: je, H: he, L: le, O: oe, LM: lm };
    const f = (s) => majuscule(remplir(s, v));
    const message = remplir(t.m, v);
    const [risque, question] = t.mal.split("~");
    const construire = (niveau) => ({
      simple: simplePourNiveau(f(t.s), remplir(t.c, v), niveau), idees: idees(f(t.i)), ton: ton(t.t), mots: motsSms(message),
      sens: f(t.sens), non_dit: f(t.nd), malentendus: [{ risque: f(risque), question: remplir(question, v) }], exemples: [t.ex], reponse: remplir(t.r, v) });
    const ctx = contexteHasard(t.ctx);
    const a = ajouterExplication("sms", ctx, message, construire, niveauxHasard());
    if (a) preparerVerification("sms", ctx, message, { simple: f(t.s), sens: f(t.sens), piege: f(t.p), question: remplir(question, v), emotionIncertaine: true });
    n += a;
  }
  return n;
}

// ---------- 3. Administratif ----------
const ENTETES = [(o) => "De : " + o + "\n", (o) => "Courrier de " + o + " :\n", (o) => "Message de " + o + "\n\n", () => ""];
function motsAdmin(t, docInfo) {
  const m = (t.mots || []).map((k) => {
    if (k.includes("|")) { const [mot, picto, explication] = k.split("|"); return { mot, picto, explication }; }
    const [explication, picto] = MOTS_ADMIN[k].split("|"); return { mot: k, picto, explication };
  });
  if (docInfo && /\{doc\}/.test(t.m)) { const [mot, picto, explication] = docInfo.split("|"); m.push({ mot, picto, explication }); }
  return m.slice(0, 4);
}
function genererModeles(categorie, modeles, cible, avecOrg) {
  let n = 0, essais = 0;
  while (n < cible && essais < cible * 30) {
    essais++;
    const t = choisir(modeles);
    const [orgm, orge] = choisir(ORGANISMES), [docm, doce, docInfo] = choisir(DOCUMENTS), [datem, datee] = choisir(DATES), [medm, mede] = choisir(MEDICAMENTS);
    const v = { org: orgm, doc: docm, date: datem, med: medm, ORG: orge, DOC: doce, DATE: datee, MED: mede };
    const f = (s) => majuscule(remplir(s, v));
    const entete = avecOrg ? choisir(ENTETES)(majuscule(orgm)) : "";
    const message = entete + f(t.m);
    const [risque, question] = t.mal.split("~");
    const origine = avecOrg && entete ? "Ce courrier vient de " + orge + ". " : "";
    const construire = (niveau) => ({
      simple: simplePourNiveau(f(t.s), remplir(t.c, v), niveau), idees: idees(f(t.i)), ton: ton(t.t), mots: motsAdmin(t, docInfo),
      sens: origine + f(t.sens), non_dit: f(t.nd), malentendus: [{ risque: f(risque), question: f(question) }], exemples: [t.ex], reponse: f(t.r) });
    const ctx = contexteHasard(categorie === "sante" ? "sante" : "administration");
    const a = ajouterExplication(categorie, ctx, message, construire, niveauxHasard());
    if (a) preparerVerification(categorie, ctx, message, { simple: f(t.s), sens: f(t.sens), piege: f(t.p), question: f(question) });
    n += a;
  }
  return n;
}

// ---------- 4. Confusions de mots ----------
const lignesConf = CONFUSIONS.trim().split("\n").map((l) => l.split("|"));
function genererConfusions(cible) {
  let n = 0, tour = 0;
  while (n < cible && tour < 10) {
    for (const [w1, d1, w2, d2, emo, phrases, sensList] of melanger(lignesConf)) {
      const ph = phrases.split("¤"), se = sensList.split("¤");
      for (let i = 0; i < ph.length && n < cible; i++) {
        const message = (tour === 0 ? "" : choisir(["Message reçu : ", "", "Bonjour, ", ""])) + ph[i];
        const autre = (i + 1) % ph.length;
        const question = "Tu peux me préciser ce que tu veux dire par « " + w1 + " » ?";
        const construire = (niveau) => ({
          simple: simplePourNiveau(se[i], se[i].replace(/\. /g, ". / "), niveau),
          idees: [{ picto: emo, texte: "« " + w1 + " » : " + d1 }, { picto: "⚠️", texte: "À ne pas confondre avec « " + w2 + " »" }],
          ton: { picto: "🤔", mot: "difficile à savoir", explication: "La phrase seule ne montre pas d'émotion claire." },
          mots: [{ mot: w1, picto: emo, explication: majuscule(d1) + "." }, { mot: w2, picto: "⚠️", explication: "À ne pas confondre : " + d2 + "." }],
          sens: se[i], non_dit: "",
          malentendus: [{ risque: "Confondre « " + w1 + " » avec « " + w2 + " » (" + d2 + ").", question }],
          exemples: ["Autre exemple : « " + ph[autre] + " » veut dire : " + minFirst(se[autre])],
          reponse: /\?\s*$/.test(ph[i]) ? "Je regarde et je te réponds." : "D'accord, merci de me prévenir." });
        const ctx = contexteHasard(choisir(["travail", "ami", "famille", "autre"]));
        const a = ajouterExplication("confusions", ctx, message, construire, niveauxHasard());
        if (a) preparerVerification("confusions", ctx, message, { simple: se[i], sens: "Ici, « " + w1 + " » veut dire : " + d1 + ".", piege: "« " + w1 + " » veut dire : " + d2, question });
        n += a;
      }
    }
    tour++;
  }
  return n;
}

// ---------- 5. Faits et opinions ----------
const EXEMPLES_FO = ["« Il fait 30 degrés » est un fait. « Il fait trop chaud » est une opinion.", "« Le film dure 2 heures » est un fait. « Le film est trop long » est une opinion.", "« Ce pull coûte 50 € » est un fait. « Ce pull est trop cher » est une opinion.", "« Le bus est arrivé à 8 h 20 » est un fait. « Ce bus est toujours en retard » est une opinion."];
function genererFaitsOpinions(cible) {
  let n = 0, essais = 0;
  while (n < cible && essais < cible * 20) {
    essais++;
    const [fait, sujet] = choisir(FAITS), [opinion, opSens] = choisir(OPINIONS);
    const message = hasard() < 0.7 ? fait + " " + opinion : opinion + " " + fait;
    const simple = "Le message contient un fait et une opinion. Le fait : " + minFirst(fait) + " L'opinion : " + opSens + ".";
    const construire = (niveau) => ({
      simple: simplePourNiveau(simple, "Un fait : " + minFirst(fait) + " / Une opinion : " + opSens + ".", niveau),
      idees: [{ picto: "📏", texte: "Un fait : on peut le vérifier" }, { picto: "💭", texte: "Une opinion : c'est un avis" }],
      ton: { picto: "💭", mot: "avis personnel", explication: "Une partie du message donne l'avis de la personne." },
      mots: [{ mot: "fait", picto: "📏", explication: "Une information que l'on peut vérifier." }, { mot: "opinion", picto: "💭", explication: "Ce que pense une personne. D'autres peuvent penser autrement." }],
      sens: "Fait (on peut le vérifier) : " + sujet + ". Opinion (avis de la personne) : " + opSens + ".",
      non_dit: "Le message ne prouve pas l'opinion. D'autres personnes peuvent avoir un autre avis.",
      malentendus: [{ risque: "Prendre l'opinion pour un fait prouvé.", question: "Pourquoi tu penses ça ?" }],
      exemples: [choisir(EXEMPLES_FO)], reponse: choisir(["Ah bon ? Pourquoi tu penses ça ?", "Je comprends. Qu'est-ce qui te fait dire ça ?", "D'accord, merci pour l'info. Moi, je ne sais pas encore quoi en penser."]) });
    const ctx = contexteHasard(choisir(["ami", "travail", "famille"]));
    const a = ajouterExplication("faits_opinions", ctx, message, construire, niveauxHasard());
    if (a) preparerVerification("faits_opinions", ctx, message, { simple, sens: "Le fait peut se vérifier. L'opinion est un avis.", piege: "C'est prouvé : " + opSens, question: "Pourquoi tu penses ça ?" });
    n += a;
  }
  return n;
}

// ---------- 6. Situations écrites à la main ----------
const lignesScen = SCENARIOS.trim().split("\n").map((l) => l.split("|"));
const CAT_SCEN = { humour: "humour", famille: "famille_amis", ami: "famille_amis", malentendu: "malentendus", sante: "sante" };
function genererScenarios() {
  let n = 0;
  for (const [cat, ctx, message, simple, court, id, tn, mots, sens, nd, mal, ex, rep, piege] of lignesScen) {
    const construire = (niveau) => ({
      simple: simplePourNiveau(simple, court, niveau), idees: idees(id), ton: ton(tn),
      mots: mots === "-" ? [] : mots.split(";").map((m) => { const [mot, picto, explication] = m.trim().split("~"); return { mot, picto, explication }; }),
      sens, non_dit: nd === "-" ? "" : nd,
      malentendus: mal.split(";").map((m) => { const [risque, question] = m.trim().split("~"); return { risque, question }; }),
      exemples: [ex], reponse: rep });
    // Chaque situation : niveaux 1, 2, 3, avec et sans contexte
    n += ajouterExplication(CAT_SCEN[cat], ctx, message, construire, [1, 2, 3]);
    n += ajouterExplication(CAT_SCEN[cat], "", message, construire, [1, 2]);
    const q = mal.split(";")[0].split("~")[1];
    preparerVerification(CAT_SCEN[cat], ctx, message, { simple, sens, piege, question: q, emotionIncertaine: /difficile à savoir/.test(tn) || cat !== "sante" });
  }
  return n;
}

// ---------- Assemblage ----------
const quotas = {};
quotas.famille_amis_humour_malentendus_sante_scenarios = genererScenarios();
quotas.expressions = genererExpressions(250);
quotas.sms = genererSms(360);
quotas.administratif = genererModeles("administratif", MODELES_ADMIN, 290, true);
quotas.sante_modeles = genererModeles("sante", MODELES_SANTE, 110, false);
quotas.confusions = genererConfusions(130);
quotas.faits_opinions = genererFaitsOpinions(130);

// Le reste : « Ai-je bien compris ? », en équilibrant les verdicts
const reste = TOTAL - exemples.length;
const types = ["oui", "non", "en partie", "incertain"], poids = [0.33, 0.3, 0.2, 0.17];
const parType = types.map((_, i) => Math.round(reste * poids[i]));
parType[0] += reste - parType.reduce((a, b) => a + b, 0);
const verifsMelangees = melanger(verifs);
let v = 0;
for (let ti = 0; ti < types.length; ti++) {
  let fait = 0;
  for (let k = 0; k < verifsMelangees.length * 3 && fait < parType[ti]; k++) fait += verifsMelangees[(v++) % verifsMelangees.length](types[ti]);
  if (fait < parType[ti]) parType[(ti + 1) % types.length] += parType[ti] - fait;
}
// Complément éventuel
for (let k = 0; exemples.length < TOTAL && k < 50000; k++) verifsMelangees[k % verifsMelangees.length](choisir(["oui", "non", "en partie"]));

if (exemples.length < TOTAL) throw new Error("Seulement " + exemples.length + " exemples générés");

// ---------- « Corriger mon message » ----------
// On part de messages corrects et on y met 1 à 3 fautes courantes. La réponse attendue est le message
// d'origine, exactement : le sens ne change jamais.
const DECOUPE = /([\p{L}'’-]+)/u;
function fautesPossibles(mots) {
  const f = [];
  const dernier = (i) => { for (let k = i - 2; k >= 0; k -= 2) if (mots[k] !== undefined && DECOUPE.test(mots[k])) return mots[k].split(/['’]/).pop().toLowerCase(); return ""; };
  mots.forEach((m, i) => {
    if (!DECOUPE.test(m) || i % 2 === 0) return; // les mots sont aux positions impaires
    const avant = dernier(i);
    if (ACCENTS[m]) f.push({ i, faux: ACCENTS[m], expl: EXPLICATIONS[m] || EXPLICATIONS.accent });
    if (MOTS_COMPOSES[m]) f.push({ i, faux: MOTS_COMPOSES[m], expl: EXPLICATIONS.compose });
    if (m === "est" && /^(il|elle|on|c|ce|qui|ça|cela|dossier|colis)$/.test(avant)) f.push({ i, faux: "et", expl: EXPLICATIONS.est });
    if (m === "et") f.push({ i, faux: "est", expl: EXPLICATIONS.et });
    if (/^(ai|as|a|avons|avez|ont)$/.test(avant) && /\p{L}{3,}é$/u.test(m)) f.push({ i, faux: m.slice(0, -1) + "er", expl: EXPLICATIONS.participe });
    if (/^(pour|de|d|à|peux|peut|veux|veut|vais|va|faut|dois|doit|pouvez|voulez|allez|souhaite|voudrais)$/.test(avant) && /\p{L}{3,}er$/u.test(m)
        && !/^(hier|cher|super|premier|dernier|léger|mer|fer|chauffer)$/.test(m)) f.push({ i, faux: m.slice(0, -2) + "é", expl: EXPLICATIONS.infinitif });
    if (m === "peux" && /^(je|tu)$/.test(avant)) f.push({ i, faux: "peut", expl: EXPLICATIONS.peux });
    if (m === "veux" && /^(je|tu)$/.test(avant)) f.push({ i, faux: "veut", expl: EXPLICATIONS.veux });
    if (m === "as" && avant === "tu") f.push({ i, faux: "a", expl: EXPLICATIONS.as });
    if (/^(les|des|mes|tes|ses|nos|vos|leurs|ces|plusieurs)$/.test(avant) && /\p{L}{3,}s$/u.test(m)) f.push({ i, faux: m.slice(0, -1), expl: EXPLICATIONS.pluriel });
    if (i === 1 && /^\p{Lu}\p{Ll}/u.test(m) && hasard() < 0.3) f.push({ i, faux: m.charAt(0).toLowerCase() + m.slice(1), expl: EXPLICATIONS.majuscule });
  });
  return f;
}
function genererCorrections(cible, sources) {
  const vus = new Set();
  let n = 0;
  for (let essai = 0; n < cible && essai < cible * 30; essai++) {
    const correct = choisir(sources);
    const mots = correct.split(DECOUPE); // texte, mot, texte, mot…
    let choisies = [];
    if (hasard() > 0.12) {
      const possibles = melanger(fautesPossibles(mots));
      const nb = 1 + Math.floor(hasard() * 3);
      const prises = new Set();
      for (const p of possibles) { if (choisies.length >= nb) break; if (!prises.has(p.i)) { prises.add(p.i); choisies.push(p); } }
      if (!choisies.length) continue;
    }
    const faux = mots.slice();
    for (const c of choisies) faux[c.i] = c.faux;
    const message = faux.join("");
    if (vus.has(message)) continue;
    vus.add(message);
    choisies.sort((a, b) => a.i - b.i);
    const reponse = {
      corrige: correct,
      changements: choisies.map((c) => ({ avant: c.faux, apres: mots[c.i], explication: c.expl })),
      remarque: choisies.length ? choisir(REMARQUES) : choisir(REMARQUES_SANS_FAUTE),
    };
    exemples.push({ id: "", categorie: "corrections", tache: "corriger", fautes: choisies.length, messages: [
      { role: "system", content: P.SYSTEME_CORR }, { role: "user", content: P.construireCorr({ message }) },
      { role: "assistant", content: JSON.stringify(reponse) }] });
    n++;
  }
  return n;
}

// Corrections de français après remplissage des modèles (« de le service » → « du service », « que il » → « qu'il »)
const corrigerFr = (t) => t
  .replace(/(?<!\p{L})([Dd])e [Ll]e (service|formulaire)/gu, (_, d, n) => (d === "D" ? "Du " : "du ") + n)
  .replace(/(?<!\p{L})([Qq])ue (il|elle|on|un|une)(?!\p{L})/gu, (_, q, m) => q + "u'" + m);
const corrigerExemple = (e) => ({ ...e, messages: e.messages.map((m) => m.role === "system" ? m : { ...m, content: corrigerFr(m.content) }) });
const explications = melanger(exemples.map(corrigerExemple)).slice(0, TOTAL);
// Sources pour les corrections : messages écrits à la main + réponses proposées par le dataset (correctes, à la 1re personne)
const reponses = [...new Set(explications.filter((e) => e.tache === "expliquer").map((e) => JSON.parse(e.messages[2].content).reponse))]
  .filter((r) => r.length >= 25 && r.length <= 200 && !/[()]/.test(r));
exemples.length = 0;
const nbCorr = genererCorrections(TOTAL_CORRECTIONS, [...MESSAGES_CORRECTS, ...MESSAGES_CORRECTS, ...reponses]);
if (nbCorr < TOTAL_CORRECTIONS) throw new Error("Seulement " + nbCorr + " corrections générées");
const final = melanger([...explications, ...exemples]).map((e, i) => ({ ...e, id: "cf-" + String(i + 1).padStart(4, "0") }));
fs.writeFileSync(path.join(ICI, "comprendre_facilement_v1.jsonl"), final.map((e) => JSON.stringify(e)).join("\n") + "\n");

const stats = {};
for (const e of final) { const k = e.tache === "verifier" ? "verifier (" + e.verdict + ")" : e.tache === "corriger" ? "corriger (" + (e.fautes ? "avec fautes" : "sans faute") + ")" : e.categorie; stats[k] = (stats[k] || 0) + 1; }
console.log("Exemples :", final.length);
console.table(stats);
