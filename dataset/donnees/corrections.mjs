// « Corriger mon message » : messages fictifs, écrits correctement, comme ceux qu'une personne veut envoyer.
// Le générateur y ajoute des fautes courantes, puis apprend au modèle à les corriger sans changer le sens.
// Aucun prénom, aucune donnée réelle.

export const MESSAGES_CORRECTS = [
  "Bonjour, je suis désolé pour mon retard de ce matin. Le bus a été supprimé.",
  "Bonjour, je voudrais prendre rendez-vous avec le médecin la semaine prochaine, si possible le matin.",
  "Merci beaucoup pour votre aide. J'ai bien reçu les documents.",
  "Bonjour madame, mon fils sera absent demain parce qu'il est malade.",
  "Je peux venir samedi après-midi. Tu veux que j'apporte quelque chose ?",
  "Bonjour, j'ai envoyé mon dossier la semaine dernière. Est-ce que vous l'avez reçu ?",
  "Désolée, je n'ai pas vu ton message hier soir. On peut se voir demain ?",
  "Bonjour monsieur, le chauffage ne marche plus depuis lundi. Pouvez-vous venir le réparer ?",
  "Je vais être en retard de dix minutes, il y a beaucoup de monde dans le métro.",
  "Merci pour le repas, c'était très bon. À bientôt !",
  "Bonjour, je souhaite annuler mon rendez-vous de jeudi. Je suis désolé pour le dérangement.",
  "Est-ce que tu peux m'appeler quand tu as le temps ? Ce n'est pas urgent.",
  "Bonjour, je n'ai pas compris le courrier que j'ai reçu. Pouvez-vous m'expliquer ?",
  "J'ai déjà payé la facture le 3 mars. Je vous envoie la preuve du paiement.",
  "Bon anniversaire ! J'espère que tu passes une très bonne journée.",
  "Je suis arrivé à la maison. Tout s'est bien passé.",
  "Bonjour, est-ce que la piscine est ouverte pendant les vacances ?",
  "Je ne pourrai pas venir à la réunion de demain. Je vous envoie mes questions par écrit.",
  "Peut-être qu'on pourrait aller au parc dimanche, s'il fait beau.",
  "Bonjour, j'ai oublié mon parapluie dans votre magasin hier. Est-ce que vous l'avez trouvé ?",
  "Les enfants ont fini leurs devoirs. On part à 18 h.",
  "Merci de m'avoir prévenu. Je vais regarder ça ce soir.",
  "Bonjour, je voudrais savoir où je dois déposer les papiers pour l'inscription.",
  "J'ai mal à la tête depuis trois jours. Est-ce que je peux avoir un rendez-vous aujourd'hui ?",
  "Tu as raison, je vais faire plus attention la prochaine fois.",
  "Bonjour, mon colis n'est toujours pas arrivé. Pouvez-vous vérifier où il se trouve ?",
  "On se retrouve devant la gare à midi, comme prévu.",
  "Je suis content que tu aies trouvé un nouveau travail. Bravo !",
  "Bonjour, est-ce qu'il reste des places pour l'atelier de mercredi ?",
  "Je n'ai pas encore reçu ma carte. Est-ce normal ?",
  "Merci pour ton message. Je réfléchis et je te réponds demain.",
  "Bonjour, je vous écris pour signaler une fuite d'eau dans la salle de bain.",
  "Est-ce que vous pouvez répéter l'heure du rendez-vous, s'il vous plaît ?",
  "J'ai trouvé tes clés dans ma voiture. Je te les rapporte ce soir.",
  "Bonjour, je voudrais changer la date de livraison. Je ne serai pas chez moi vendredi.",
  "Les résultats sont arrivés. Je vais les montrer au médecin la semaine prochaine.",
  "Ce n'est pas grave, ça arrive à tout le monde.",
  "Bonjour, je cherche un rendez-vous-pour renouveler ma carte d'identité.".replace("-pour", " pour"),
  "Je suis désolé, je me suis trompé de jour. Je viendrai mardi.",
  "Merci pour votre réponse rapide. C'est très clair maintenant.",
  "Bonjour, mes voisins font beaucoup de bruit la nuit. Que puis-je faire ?",
  "Je t'ai envoyé les photos de la fête. Dis-moi si tu les as reçues.",
  "Bonjour, j'ai bien noté le rendez-vous du 12 mai à 14 h. Merci.",
  "Tu peux garder le livre encore une semaine, je n'en ai pas besoin.",
  "Bonjour, je voudrais savoir si mon dossier est complet. Il me manque peut-être un papier.",
  "Je suis fatigué ce soir, on peut en parler demain ?",
  "Les fenêtres de l'appartement ne ferment pas bien. Pouvez-vous envoyer quelqu'un ?",
  "J'ai déjà essayé de vous appeler deux fois, mais personne n'a répondu.",
];

// Mots avec accent : forme correcte -> forme fautive fréquente
export const ACCENTS = {
  "très": "tres", "déjà": "deja", "après": "apres", "même": "meme", "été": "ete", "désolé": "desole",
  "désolée": "desolee", "bientôt": "bientot", "prêt": "pret", "fête": "fete", "réunion": "reunion",
  "problème": "probleme", "médecin": "medecin", "reçu": "recu", "reçues": "recues", "fenêtres": "fenetres",
  "arrivé": "arrive", "à": "a", "où": "ou", "ça": "sa", "été.": "ete.", "écris": "ecris", "écrit": "ecrit",
  "vérifier": "verifier", "réparer": "reparer", "répéter": "repeter", "réponse": "reponse", "réponds": "repond",
  "préparer": "preparer", "prévenu": "prevenu", "prévu": "prevu", "pièce": "piece",
  "dérangement": "derangement", "résultats": "resultats", "fatigué": "fatigue", "trompé": "trompe",
  "intéressé": "interesse", "mère": "mere", "père": "pere", "frère": "frere", "école": "ecole",
};

// Mots composés et élisions
export const MOTS_COMPOSES = {
  "peut-être": "peut être", "rendez-vous": "rendez vous", "aujourd'hui": "aujourdhui",
  "après-midi": "après midi", "quelqu'un": "quelquun", "Est-ce": "Est ce", "est-ce": "est ce", "Dis-moi": "Dis moi",
};

export const EXPLICATIONS = {
  "à": "« à » avec un accent sert pour un lieu ou un moment. « a » sans accent vient du verbe avoir.",
  "où": "« où » avec un accent parle d'un lieu. « ou » sans accent veut dire « ou bien ».",
  "ça": "« ça » veut dire « cela ». « sa » veut dire « à elle » ou « à lui ».",
  accent: "Ce mot s'écrit avec un accent.",
  compose: "Ce mot s'écrit avec un trait d'union ou une apostrophe.",
  est: "« est » vient du verbe être : « il est », « c'est ». « et » sert à relier deux mots.",
  et: "« et » sert à relier deux mots. « est » vient du verbe être.",
  participe: "Après « avoir » (j'ai, tu as, il a…), on écrit « -é » : « j'ai mangé ».",
  infinitif: "Après « pour », « de », « à » ou un verbe comme « pouvoir », on écrit « -er » : « je peux venir », « pour manger ».",
  peux: "Avec « je » et « tu », on écrit « peux ».",
  veux: "Avec « je » et « tu », on écrit « veux ».",
  as: "Avec « tu », on écrit « as ».",
  pluriel: "Après « les », « des », « mes »…, le mot est au pluriel : il prend un « s ».",
  majuscule: "Une phrase commence par une majuscule.",
};

export const REMARQUES = [
  "Le message est clair. Les corrections sont petites.",
  "Le sens du message n'a pas changé. Il est prêt à être envoyé.",
  "C'est un bon message. Il y avait juste quelques petites fautes.",
  "Le message dit la même chose qu'avant, avec une orthographe corrigée.",
];
export const REMARQUES_SANS_FAUTE = [
  "Le message est déjà correct. Vous pouvez l'envoyer.",
  "Aucune faute trouvée. Le message est clair.",
];
