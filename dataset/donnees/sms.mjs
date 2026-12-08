// Messages courts fictifs (SMS, WhatsApp, Messenger). Aucun prénom.
// Abréviations : abréviation | forme complète | explication simple | emoji
export const ABREVIATIONS = `
slt|salut|Une façon familière de dire bonjour.|👋
stp|s'il te plaît|Une façon polie de demander.|🙏
svp|s'il vous plaît|Une façon polie de demander.|🙏
dsl|désolé|La personne s'excuse.|😔
tkt|t'inquiète|Ne t'inquiète pas.|😌
jsp|je ne sais pas|La personne ne sait pas.|🤷
mdr|mort de rire|La personne trouve ça drôle.|😂
ptdr|pété de rire|La personne trouve ça très drôle.|🤣
rdv|rendez-vous|Un moment prévu pour se voir.|📅
pk|pourquoi|Une question pour connaître la raison.|❓
pcq|parce que|Pour donner une raison.|💬
bcp|beaucoup|Une grande quantité.|➕
qd|quand|Une question sur le moment.|⏰
dac|d'accord|La personne est d'accord.|👍
ok|d'accord|La personne est d'accord.|👌
cc|coucou|Une façon familière de dire bonjour.|👋
bjr|bonjour|Une façon de dire bonjour.|👋
bsr|bonsoir|Une façon de dire bonsoir.|🌙
pr|pour|Le mot « pour ».|➡️
ds|dans|Le mot « dans ».|📦
tjrs|toujours|Le mot « toujours ».|🔁
auj|aujourd'hui|Le jour où on écrit.|📆
dem1|demain|Le jour après aujourd'hui.|📆
a+|à plus tard|Une façon de dire au revoir.|👋
asap|le plus vite possible|Mot anglais : « as soon as possible ».|⚡
osef|on s'en fiche|La personne dit que ce n'est pas important pour elle.|🙄
jtm|je t'aime|La personne dit qu'elle aime.|❤️
bz|bisous|Une façon affectueuse de dire au revoir.|😘
nn|non|La réponse est non.|❌
ui|oui|La réponse est oui.|✅
mtn|maintenant|En ce moment.|⏱️
vrmt|vraiment|Le mot « vraiment ».|❗
tt|tout|Le mot « tout ».|🔢
qqn|quelqu'un|Une personne, sans dire laquelle.|👤
qqch|quelque chose|Une chose, sans dire laquelle.|📦
wesh|salut (très familier)|Une façon très familière de dire bonjour.|✌️
bg|beau gosse|Un compliment familier, souvent pour rire.|😎
re|rebonjour|La personne dit bonjour à nouveau.|👋
lol|je ris|Mot anglais pour dire que c'est drôle.|😄
oklm|au calme|Tranquille, sans stress.|😎
mrc|merci|La personne dit merci.|🙏
cv|ça va|Pour demander ou dire que tout va bien.|🙂
`;

// Valeurs qui varient. [dans le message, dans l'explication]
export const JOURS = [["demain", "demain"], ["samedi", "samedi"], ["dimanche", "dimanche"], ["lundi", "lundi"], ["ce soir", "ce soir"], ["vendredi", "vendredi"], ["mercredi", "mercredi"], ["ce week-end", "ce week-end"]];
export const HEURES = [["18h", "18 h"], ["19h30", "19 h 30"], ["14h", "14 h"], ["20h", "20 h"], ["10h", "10 h"], ["midi", "midi"], ["17h15", "17 h 15"], ["9h", "9 h"]];
export const LIEUX = [["devant la gare", "devant la gare"], ["au café d'en bas", "au café en bas"], ["chez moi", "chez la personne qui écrit"], ["au parc", "au parc"], ["devant le ciné", "devant le cinéma"], ["à la sortie du métro", "à la sortie du métro"], ["au resto du coin", "au restaurant du quartier"], ["devant l'école", "devant l'école"]];
export const OBJETS = [["mon chargeur", "son chargeur"], ["mes clés", "ses clés"], ["mon parapluie", "son parapluie"], ["mon livre", "son livre"], ["ma veste", "sa veste"], ["mes lunettes", "ses lunettes"], ["la boîte en plastique", "la boîte en plastique"], ["mon câble", "son câble"]];

// Modèles de messages. {j} jour, {h} heure, {l} lieu, {o} objet. Majuscules ({J} {H} {L} {O}) = forme pour l'explication.
// Champs : contexte, message, simple, court (niveau 3), idées, ton, sens, non-dit, malentendus, exemple, réponse, mauvaise compréhension
export const MODELES_SMS = [
  { ctx: "ami", m: "Slt ! On se voit {j} vers {h} {l} ? Dis-moi stp",
    s: "Bonjour ! La personne propose de se voir {J}, vers {H}, {L}. Elle attend votre réponse.",
    c: "Rendez-vous {J}.\nVers {H}.\n{L}.\nRépondez oui ou non.",
    i: "📅 Se voir {J};⏰ Vers {H};📍 {L}", t: "🙂|amical|Le message dit bonjour et propose un rendez-vous.",
    sens: "La personne veut savoir si vous êtes libre {J} vers {H}. Elle attend une réponse : oui ou non.",
    nd: "Le message ne dit pas ce que vous allez faire ensemble.",
    mal: "Penser que le rendez-vous est déjà sûr. Ce n'est qu'une proposition.~C'est d'accord pour {J} à {H} ?",
    ex: "Comme quand on vous propose un café et que vous répondez si vous êtes libre.",
    r: "Salut ! Oui, c'est bon pour moi {J} à {H} {LM}.", p: "La personne annule le rendez-vous de {J}." },
  { ctx: "ami", m: "Dsl je serai en retard, je suis ds le bus. Tkt j'arrive vers {h}",
    s: "La personne s'excuse : elle sera en retard. Elle est dans le bus. Elle arrive vers {H}. Il ne faut pas s'inquiéter.",
    c: "Elle est en retard.\nElle est dans le bus.\nElle arrive vers {H}.",
    i: "😔 Elle s'excuse;🚌 Elle est dans le bus;⏰ Arrivée vers {H}", t: "😌|rassurant|La personne s'excuse et dit de ne pas s'inquiéter.",
    sens: "La personne vient quand même. Elle sera juste en retard. Elle arrive vers {H}.",
    nd: "Le message ne dit pas pourquoi elle est en retard.",
    mal: "Croire que la personne ne vient plus. Elle vient, mais plus tard.~Tu arrives toujours vers {H} ?",
    ex: "Comme quand un ami vous écrit « j'arrive dans 10 minutes ».",
    r: "Pas de souci, je t'attends. À tout à l'heure !", p: "La personne ne vient plus." },
  { ctx: "famille", m: "Cc, tu peux me ramener {o} {j} stp ? Mrc bz",
    s: "Bonjour. La personne vous demande de lui rapporter {O} {J}. Elle dit merci et bisous.",
    c: "Rapportez {O}.\nC'est pour {J}.\nElle dit merci.",
    i: "📦 Rapporter {O};📅 {J};🙏 Elle dit merci", t: "😊|affectueux|Le message finit par « merci » et « bisous ».",
    sens: "La personne a besoin de {O}. Elle vous demande de le rapporter {J}.",
    nd: "Le message ne dit pas à quelle heure.",
    mal: "Penser que c'est un ordre. C'est une demande polie, avec « s'il te plaît ».~Je te le rapporte vers quelle heure {J} ?",
    ex: "Comme quand vous prêtez un objet et que vous demandez qu'on vous le rende.",
    r: "Oui, je te le rapporte {J}. Vers quelle heure ?", p: "La personne vous offre {O}." },
  { ctx: "ami", m: "Jsp si je pourrai venir {j}, je te dis qd je sais",
    s: "La personne ne sait pas encore si elle pourra venir {J}. Elle vous dira quand elle saura.",
    c: "Elle ne sait pas encore.\nPeut-être {J}.\nElle vous écrira.",
    i: "🤷 Elle ne sait pas;📅 {J};💬 Elle vous dira plus tard", t: "😐|incertain|La personne ne peut pas encore répondre.",
    sens: "Ce n'est ni oui, ni non. La personne vous répondra plus tard.",
    nd: "Le message ne dit pas quand elle saura, ni pourquoi elle hésite.",
    mal: "Penser que c'est un « non ». Ce n'est pas encore décidé.~Tu peux me dire avant quand ?",
    ex: "Comme quand on attend son planning de travail pour savoir si on est libre.",
    r: "D'accord, dis-moi dès que tu sais. Si possible avant {J}.", p: "La personne a dit non pour {J}." },
  { ctx: "travail", m: "Bjr, la réunion est déplacée à {h} {j}. Merci de confirmer svp",
    s: "Bonjour. La réunion change d'heure : elle aura lieu {J} à {H}. On vous demande de confirmer.",
    c: "La réunion change.\n{J} à {H}.\nRépondez pour confirmer.",
    i: "🔁 La réunion change;📅 {J} à {H};✅ Confirmer", t: "😐|neutre|C'est une information de travail, polie.",
    sens: "Il faut noter la nouvelle heure et répondre pour dire que vous avez bien reçu le message.",
    nd: "Le message ne dit pas pourquoi la réunion est déplacée, ni où elle a lieu.",
    mal: "Penser que la réunion est annulée. Elle est seulement déplacée.~La réunion a toujours lieu au même endroit ?",
    ex: "Comme quand un rendez-vous chez le médecin change d'heure.",
    r: "Bonjour, c'est noté pour {J} à {H}. Merci.", p: "La réunion est annulée." },
  { ctx: "ami", m: "Mdr t'as vu la vidéo que je t'ai envoyée ?? Réponds qd tu peux",
    s: "La personne trouve une vidéo très drôle. Elle vous l'a envoyée. Elle demande si vous l'avez vue.",
    c: "Elle a envoyé une vidéo.\nElle la trouve drôle.\nRépondez quand vous pouvez.",
    i: "😂 Vidéo drôle;👀 L'avez-vous vue ?;⏳ Pas pressé", t: "😄|joyeux|« mdr » montre que la personne rit.",
    sens: "La personne veut partager un moment drôle avec vous. Ce n'est pas urgent.",
    nd: "Le message ne dit pas de quoi parle la vidéo.",
    mal: "Penser que « mdr » parle de la mort. Cela veut dire que la personne rit.~C'est quelle vidéo ?",
    ex: "Comme quand on montre une photo drôle à un ami.",
    r: "Pas encore, je la regarde ce soir !", p: "Quelqu'un est mort." },
  { ctx: "famille", m: "T où ? On t'attend {l} depuis 20 min",
    s: "La personne demande où vous êtes. Des personnes vous attendent {L} depuis 20 minutes.",
    c: "Où êtes-vous ?\nOn vous attend.\n{L}.",
    i: "❓ Où êtes-vous ?;📍 {L};⏳ 20 minutes d'attente", t: "😕|impatient|Le message est court et parle du temps d'attente.",
    sens: "On vous attend. La personne veut savoir où vous êtes et quand vous arrivez.",
    nd: "Le message ne dit pas si la personne est fâchée.",
    mal: "Penser que la personne est en colère. Elle est peut-être juste inquiète ou impatiente.~J'arrive dans combien de temps, tu veux savoir ?",
    ex: "Comme quand on attend un ami au cinéma et que le film va commencer.",
    r: "Désolé ! J'arrive dans 10 minutes.", p: "La personne vous demande de rester chez vous." },
  { ctx: "ami", m: "Ui dac pr {j} ! A+",
    s: "La personne dit oui. Elle est d'accord pour {J}. Elle dit au revoir.",
    c: "Oui.\nD'accord pour {J}.\nAu revoir.",
    i: "✅ Oui;📅 {J};👋 Au revoir", t: "🙂|amical|Le message est court et positif.",
    sens: "La réponse est oui pour {J}.",
    nd: "Le message ne redit pas l'heure ni le lieu.",
    mal: "Penser que « a+ » est une note. Cela veut dire « à plus tard ».~On garde la même heure ?",
    ex: "Comme quand on répond « c'est bon » à une invitation.",
    r: "Super ! À {J} alors.", p: "La personne refuse pour {J}." },
  { ctx: "travail", m: "Peux-tu m'envoyer le doc asap ? Merci !",
    s: "La personne vous demande d'envoyer le document le plus vite possible. Elle dit merci.",
    c: "Envoyez le document.\nLe plus vite possible.",
    i: "📄 Le document;⚡ Vite;🙏 Merci", t: "😐|pressé|« asap » veut dire que c'est urgent.",
    sens: "La personne a besoin du document vite. Il faut l'envoyer dès que vous pouvez.",
    nd: "Le message ne dit pas quel document exactement, ni pourquoi c'est urgent.",
    mal: "Ne pas comprendre « asap » et répondre trop tard.~Tu parles de quel document exactement ?",
    ex: "Comme quand un collègue doit imprimer un dossier pour une réunion qui commence bientôt.",
    r: "Bonjour, je vous l'envoie tout de suite.", p: "Le document n'est pas pressé." },
  { ctx: "ami", m: "Wesh cv ? Tu fais qqch {j} ?",
    s: "Bonjour, ça va ? La personne demande si vous avez quelque chose de prévu {J}.",
    c: "Ça va ?\nÊtes-vous libre {J} ?",
    i: "👋 Bonjour;🙂 Ça va ?;📅 Libre {J} ?", t: "✌️|familier|« wesh » est une façon très familière de dire bonjour.",
    sens: "La personne veut peut-être vous proposer une activité {J}.",
    nd: "Le message ne dit pas ce que la personne veut faire.",
    mal: "Penser que « wesh » est une insulte. C'est juste « salut ».~Pourquoi, tu as une idée pour {J} ?",
    ex: "Comme quand un ami demande « t'es dispo ? » avant de proposer une sortie.",
    r: "Ça va et toi ? Je suis libre {J}, tu proposes quoi ?", p: "La personne vous reproche quelque chose." },
  { ctx: "famille", m: "Pk tu réponds pas ? Rappelle-moi stp c important",
    s: "La personne demande pourquoi vous ne répondez pas. Elle vous demande de la rappeler. Elle dit que c'est important.",
    c: "Rappelez la personne.\nC'est important.",
    i: "📞 Rappeler;❗ Important;❓ Pas de réponse", t: "😟|inquiet ou pressé|La personne insiste et dit que c'est important.",
    sens: "La personne a besoin de vous parler. Il faut la rappeler dès que possible.",
    nd: "Le message ne dit pas de quoi il s'agit, ni si c'est grave.",
    mal: "Penser que la personne est fâchée. Elle a peut-être juste besoin de vous parler vite.~C'est grave ? Je te rappelle tout de suite.",
    ex: "Comme quand un proche doit vous donner une information avant ce soir.",
    r: "Désolé, je n'avais pas vu. Je te rappelle tout de suite.", p: "La personne dit que ce n'est pas important." },
  { ctx: "ami", m: "Mrc pr {j}, c'était trop bien ! Bz",
    s: "La personne vous remercie pour {J}. Elle a passé un très bon moment. Elle vous fait des bisous.",
    c: "Merci pour {J}.\nC'était très bien.",
    i: "🙏 Merci;🎉 Très bon moment;😘 Bisous", t: "😊|reconnaissant|La personne dit merci et « trop bien ».",
    sens: "La personne est contente du moment passé avec vous {J}.",
    nd: "Le message ne propose pas de nouvelle date.",
    mal: "Penser que « trop bien » veut dire « trop » au sens négatif. Ici, cela veut dire « très bien ».~On refait ça bientôt ?",
    ex: "Comme quand on remercie après un repas chez des amis.",
    r: "Merci à toi, moi aussi j'ai passé un super moment !", p: "La personne n'a pas aimé {J}." },
  { ctx: "travail", m: "Re, tjrs ok pr le rdv de {h} ?",
    s: "La personne vous écrit à nouveau. Elle demande si le rendez-vous de {H} est toujours d'accord.",
    c: "Rendez-vous à {H}.\nC'est toujours bon ?",
    i: "📅 Rendez-vous à {H};❓ Toujours d'accord ?", t: "😐|neutre|C'est une simple vérification.",
    sens: "La personne veut vérifier que le rendez-vous de {H} est maintenu.",
    nd: "Le message ne dit pas le lieu du rendez-vous.",
    mal: "Penser que « re » veut dire autre chose. C'est « rebonjour ».~Oui. On se retrouve au même endroit ?",
    ex: "Comme quand on rappelle un rendez-vous pour être sûr.",
    r: "Oui, toujours d'accord pour {H}. À tout à l'heure.", p: "La personne annule le rendez-vous." },
  { ctx: "ami", m: "Osef de ce qu'ils disent, t'as bien fait",
    s: "La personne dit que ce que les autres disent n'a pas d'importance. Selon elle, vous avez bien fait.",
    c: "Ce que disent les autres : pas important.\nVous avez bien fait.",
    i: "🙄 Pas important;👍 Vous avez bien fait", t: "🤝|soutien|La personne vous soutient.",
    sens: "La personne est de votre côté. Elle trouve que vous avez fait le bon choix.",
    nd: "Le message ne dit pas ce que les autres ont dit.",
    mal: "Penser que « osef » est contre vous. Ici, c'est contre les critiques des autres.~Merci. Tu penses vraiment que j'ai bien fait ?",
    ex: "Comme quand un ami dit « ne les écoute pas, tu as raison ».",
    r: "Merci, ça me fait du bien de lire ça.", p: "La personne pense que vous avez mal fait." },
  { ctx: "famille", m: "Jtm, bonne journée ! Pense à {o} 😉",
    s: "La personne vous dit qu'elle vous aime et vous souhaite une bonne journée. Elle vous rappelle de ne pas oublier {O}.",
    c: "Elle vous aime.\nBonne journée.\nN'oubliez pas {O}.",
    i: "❤️ Je t'aime;☀️ Bonne journée;📌 Pensez à {O}", t: "🥰|affectueux|« jtm » veut dire « je t'aime ».",
    sens: "C'est un message gentil, avec un petit rappel pour {O}.",
    nd: "Le message ne dit pas pourquoi il faut penser à {O}.",
    mal: "Ne pas voir le rappel à la fin du message.~Merci ! Je dois faire quoi avec {O} ?",
    ex: "Comme un petit mot sur la table : « bonne journée, n'oublie pas tes clés ».",
    r: "Moi aussi ! Merci, je n'oublie pas.", p: "La personne vous demande d'acheter {O}." },
  { ctx: "ami", m: "C bon j'ai trouvé qqn pr {j}, mrc qd même !",
    s: "La personne a trouvé quelqu'un d'autre pour {J}. Elle vous remercie quand même.",
    c: "Elle a trouvé quelqu'un.\nPour {J}.\nVous n'avez plus besoin d'aider.",
    i: "✅ Elle a trouvé quelqu'un;📅 {J};🙏 Merci quand même", t: "🙂|amical|La personne remercie, sans reproche.",
    sens: "Vous n'avez plus besoin d'aider {J}. La personne a une solution.",
    nd: "Le message ne dit pas qui va aider.",
    mal: "Penser que la personne est fâchée contre vous. Elle dit merci.~D'accord ! Si tu as encore besoin, dis-moi.",
    ex: "Comme quand vous cherchez quelqu'un pour garder votre chat et qu'un voisin accepte.",
    r: "Super, tant mieux ! Dis-moi si tu as besoin une autre fois.", p: "La personne vous demande encore de l'aide pour {J}." },
  { ctx: "ami", m: "Tu peux me prêter {o} vrmt vite ? J'en ai besoin mtn",
    s: "La personne vous demande de lui prêter {O}, très vite. Elle en a besoin maintenant.",
    c: "Prêtez {O}.\nMaintenant.",
    i: "🤝 Prêter {O};⚡ Tout de suite", t: "😬|pressé|« vrmt vite » et « mtn » montrent l'urgence.",
    sens: "C'est une demande urgente : la personne a besoin de {O} maintenant.",
    nd: "Le message ne dit pas pourquoi c'est urgent, ni quand l'objet sera rendu.",
    mal: "Penser que la personne veut garder {O}. Elle demande de le prêter.~Tu me le rends quand ?",
    ex: "Comme quand un voisin a besoin d'un tournevis pour réparer une fuite.",
    r: "Oui, je te l'apporte. Tu me le rends demain ?", p: "La personne veut acheter {O}." },
  { ctx: "travail", m: "Bsr, dsl pr l'heure. Pouvez-vous être là à {h} {j} au lieu de 9h ?",
    s: "Bonsoir. La personne s'excuse d'écrire tard. Elle vous demande de venir {J} à {H}, et non à 9 h.",
    c: "Nouvel horaire.\n{J} à {H}.\nPas à 9 h.",
    i: "🌙 Message tard;🔁 Changement d'heure;⏰ {J} à {H}", t: "😐|poli|La personne s'excuse et demande poliment.",
    sens: "Votre horaire change pour {J} : il faut venir à {H}.",
    nd: "Le message ne dit pas pourquoi l'horaire change.",
    mal: "Garder l'ancien horaire de 9 h.~C'est bien à {H}, et non plus à 9 h ?",
    ex: "Comme quand votre planning de travail change la veille.",
    r: "Bonsoir, c'est noté : je serai là {J} à {H}.", p: "Il faut venir à 9 h comme prévu." },
  { ctx: "ami", m: "Ptdr je suis tombé ds la flaque devant tt le monde 🤣",
    s: "La personne raconte qu'elle est tombée dans une flaque d'eau devant tout le monde. Elle en rit beaucoup.",
    c: "Elle est tombée dans une flaque.\nElle en rit.",
    i: "💦 Une flaque;🤣 Elle rit", t: "🤣|drôle|« ptdr » et l'emoji montrent qu'elle rit d'elle-même.",
    sens: "La personne partage un moment gênant mais drôle. Elle n'est pas triste.",
    nd: "Le message ne dit pas si elle s'est fait mal.",
    mal: "Penser que c'est grave. La personne en rit.~Tu ne t'es pas fait mal au moins ?",
    ex: "Comme quand on rate une marche et qu'on rigole avec ses amis.",
    r: "Haha ! Tu ne t'es pas fait mal j'espère ?", p: "La personne est blessée et triste." },
  { ctx: "famille", m: "On mange {l} {j}, tu viens ? Dis-moi avant {h} pr la résa",
    s: "Il y a un repas {L} {J}. La personne vous invite. Il faut répondre avant {H} pour la réservation.",
    c: "Repas {J}.\nVous êtes invité.\nRépondez avant {H}.",
    i: "🍽️ Repas {J};📍 {L};⏰ Répondre avant {H}", t: "🙂|chaleureux|C'est une invitation.",
    sens: "La personne doit réserver. Elle a besoin de votre réponse avant {H}.",
    nd: "Le message ne dit pas qui sera là.",
    mal: "Penser que le repas est à {H}. {H} est l'heure limite pour répondre.~Le repas est à quelle heure ?",
    ex: "Comme quand on doit dire combien de personnes viennent pour réserver une table.",
    r: "Oui, je viens avec plaisir ! Le repas est à quelle heure ?", p: "Le repas commence à {H}." },
  { ctx: "ami", m: "Nn c pas ce que je voulais dire, dsl si tu l'as mal pris",
    s: "La personne dit que vous avez mal compris son message d'avant. Elle s'excuse si vous avez été blessé.",
    c: "Ce n'était pas son idée.\nElle s'excuse.",
    i: "❌ Ce n'est pas ce qu'elle voulait dire;😔 Elle s'excuse", t: "😔|désolé|La personne s'excuse.",
    sens: "La personne veut éviter un malentendu. Elle ne voulait pas vous blesser.",
    nd: "Le message ne dit pas ce qu'elle voulait vraiment dire.",
    mal: "Penser qu'elle se moque. Elle cherche à s'excuser.~Qu'est-ce que tu voulais dire alors ?",
    ex: "Comme quand une blague est mal comprise et qu'on s'explique.",
    r: "Merci de me le dire. Tu peux m'expliquer ce que tu voulais dire ?", p: "La personne confirme ce qu'elle a dit avant." },
  { ctx: "ami", m: "Oklm ce soir, film et pizza 🍕 tu passes si tu veux",
    s: "Ce soir, la personne reste tranquille avec un film et une pizza. Vous pouvez passer si vous voulez.",
    c: "Ce soir : film et pizza.\nVous pouvez venir.\nCe n'est pas obligé.",
    i: "😎 Soirée calme;🍕 Film et pizza;🚪 Venez si vous voulez", t: "😎|détendu|« oklm » veut dire « au calme ».",
    sens: "C'est une invitation libre, sans obligation.",
    nd: "Le message ne dit pas à quelle heure.",
    mal: "Penser que c'est obligatoire. « Si tu veux » montre que vous êtes libre.~Je peux passer vers quelle heure ?",
    ex: "Comme quand un voisin dit « passe boire un café quand tu veux ».",
    r: "Bonne idée ! Je passe vers 20 h si ça te va.", p: "La personne vous oblige à venir." },
  { ctx: "travail", m: "Bjr, le colis sera livré {j} entre {h} et 18h. Merci d'être présent.",
    s: "Bonjour. Le colis arrivera {J}, entre {H} et 18 h. Il faut être là pour le recevoir.",
    c: "Colis {J}.\nEntre {H} et 18 h.\nSoyez là.",
    i: "📦 Livraison {J};⏰ Entre {H} et 18 h;🏠 Être présent", t: "😐|officiel|C'est un message automatique de livraison.",
    sens: "Il faut être chez vous pendant ce créneau pour recevoir le colis.",
    nd: "Le message ne dit pas ce qui se passe si vous êtes absent.",
    mal: "Penser que le livreur vient exactement à {H}. Il peut venir à n'importe quel moment du créneau.~Que se passe-t-il si je suis absent ?",
    ex: "Comme quand un technicien dit qu'il viendra « dans la matinée ».",
    r: "(Souvent, on ne répond pas à ce type de message. Si besoin, on peut changer la date sur le site du livreur.)", p: "Le livreur arrive à {H} pile." },
  { ctx: "ami", m: "Tu crois que qqn a vu {o} ? Je l'ai perdu {l} jsp qd",
    s: "La personne a perdu {O} {L}. Elle ne sait pas quand. Elle demande si quelqu'un l'a vu.",
    c: "Objet perdu : {O}.\n{L}.\nQuelqu'un l'a vu ?",
    i: "🔍 Perdu : {O};📍 {L};❓ Quelqu'un l'a vu ?", t: "😟|inquiet|La personne a perdu quelque chose.",
    sens: "La personne cherche {O}. Elle demande de l'aide.",
    nd: "Le message ne dit pas quand exactement l'objet a été perdu.",
    mal: "Penser qu'elle vous accuse. Elle demande seulement si quelqu'un l'a vu.~Je n'ai rien vu, mais je peux demander autour de moi ?",
    ex: "Comme quand on cherche ses clés partout dans la maison.",
    r: "Je ne l'ai pas vu, mais je regarde et je te dis.", p: "La personne vous accuse d'avoir pris {O}." },
  { ctx: "famille", m: "Auj c'est l'anniv de mamie, oublie pas de l'appeler 🎂",
    s: "Aujourd'hui, c'est l'anniversaire de la grand-mère. La personne vous rappelle de l'appeler.",
    c: "Anniversaire de la grand-mère.\nAujourd'hui.\nAppelez-la.",
    i: "🎂 Anniversaire;📞 Appeler la grand-mère;📆 Aujourd'hui", t: "🙂|rappel gentil|C'est un rappel, sans reproche.",
    sens: "Il faut appeler la grand-mère aujourd'hui pour lui souhaiter son anniversaire.",
    nd: "Le message ne dit pas son âge, ni s'il y a une fête.",
    mal: "Lire « anniv » sans comprendre. C'est « anniversaire ».~Il y a une fête prévue ?",
    ex: "Comme une alarme sur le téléphone pour ne pas oublier.",
    r: "Merci de me le rappeler ! Je l'appelle ce soir.", p: "C'est votre anniversaire." },
];
