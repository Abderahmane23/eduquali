-- =============================================================================
-- 0102 — Les questions du jour du propriétaire (20/12)
-- =============================================================================
--
-- 90 questions fournies par le propriétaire (Afrique, humanité, espace, santé),
-- avec leur explication. Les 60 premières, mélangées, forment la réserve des
-- questions du jour : trois par jour, en fenêtre, l'une après l'autre, chacune
-- suivie de son explication. Une bonne réponse rapporte 10 points, la
-- première fois seulement pour une question donnée.
--
-- Les 30 suivantes deviennent trois quiz publiés de dix questions.
--
-- Tiré de shared/contenus/questions-du-jour.json par questions_du_jour.py.
-- =============================================================================

begin;

create table if not exists banque_du_jour (
  id           text primary key,
  rang         integer not null unique check (rang >= 1),
  question     text not null,
  reponses     jsonb not null,
  juste        text not null,
  explication  text not null
);

alter table banque_du_jour enable row level security;

comment on table banque_du_jour is
  'La réserve des questions du jour (0102). La bonne réponse ne sort qu''après '
  'la réponse de l''élève, par le Worker.';

create table if not exists reponses_du_jour (
  user_id      uuid not null references profiles (id) on delete cascade,
  jour         date not null,
  question_id  text not null references banque_du_jour (id) on delete cascade,
  juste        boolean not null,
  repondu_le   timestamptz not null default now(),
  primary key (user_id, jour, question_id)
);

alter table reponses_du_jour enable row level security;

comment on table reponses_du_jour is
  'Les réponses aux questions du jour (0102), trois par jour au plus. Elles '
  'comptent dans la série de la semaine.';

insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-30', 1, 'Le choléra se transmet surtout par :', '[{"id": "qdj-30-a", "libelle": "Une poignée de main au soleil"}, {"id": "qdj-30-b", "libelle": "L’eau ou les aliments souillés par une bactérie"}, {"id": "qdj-30-c", "libelle": "Le bruit"}]'::jsonb, 'qdj-30-b', 'La bactérie Vibrio cholerae provoque une forte diarrhée, et le corps perd son eau très vite. L’eau potable, les latrines et les sels de réhydratation sauvent des vies.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-10', 2, 'Qu’est-ce que le microbiote intestinal ?', '[{"id": "qdj-10-a", "libelle": "Une maladie de l’estomac"}, {"id": "qdj-10-b", "libelle": "Les milliards de petits êtres vivants qui habitent nos intestins"}, {"id": "qdj-10-c", "libelle": "Une sorte de vitamine"}]'::jsonb, 'qdj-10-b', 'La plupart de ces microbes sont utiles. Ils aident à digérer, fabriquent certaines vitamines et entraînent les défenses du corps.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-21', 3, 'Quel est le plus long fleuve d’Afrique ?', '[{"id": "qdj-21-a", "libelle": "Le Nil"}, {"id": "qdj-21-b", "libelle": "Le Congo"}, {"id": "qdj-21-c", "libelle": "Le Niger"}]'::jsonb, 'qdj-21-a', 'Le Nil mesure environ 6 650 km et traverse onze pays avant de se jeter dans la Méditerranée. La civilisation égyptienne est née sur ses rives.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-47', 4, 'Quel écrivain guinéen a écrit « L’Enfant noir » ?', '[{"id": "qdj-47-a", "libelle": "Camara Laye"}, {"id": "qdj-47-b", "libelle": "Chinua Achebe"}, {"id": "qdj-47-c", "libelle": "Léopold Sédar Senghor"}]'::jsonb, 'qdj-47-a', 'Publié en 1953, ce livre raconte son enfance à Kouroussa, en Haute-Guinée. C’est l’un des romans africains les plus lus dans le monde.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-41', 5, 'En 1896, à Adoua, l’Éthiopie de l’empereur Ménélik II a vaincu l’armée :', '[{"id": "qdj-41-a", "libelle": "De la France"}, {"id": "qdj-41-b", "libelle": "De l’Italie"}, {"id": "qdj-41-c", "libelle": "Du Portugal"}]'::jsonb, 'qdj-41-b', 'Cette victoire a permis à l’Éthiopie de rester indépendante pendant que presque toute l’Afrique était colonisée. Elle a donné de l’espoir à tout le continent.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-14', 6, 'Les antibiotiques agissent contre :', '[{"id": "qdj-14-a", "libelle": "Les virus, comme la grippe"}, {"id": "qdj-14-b", "libelle": "Toutes les maladies"}, {"id": "qdj-14-c", "libelle": "Les bactéries"}]'::jsonb, 'qdj-14-c', 'Les antibiotiques ne font rien contre les virus du rhume ou de la grippe. En prendre sans besoin rend les bactéries résistantes, et le médicament ne marche plus le jour où il est nécessaire.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-53', 7, 'Quel est l’animal terrestre le plus rapide ?', '[{"id": "qdj-53-a", "libelle": "Le lion"}, {"id": "qdj-53-b", "libelle": "Le guépard"}, {"id": "qdj-53-c", "libelle": "La gazelle"}]'::jsonb, 'qdj-53-b', 'Le guépard, qui vit en Afrique, peut dépasser 100 km/h sur une courte distance. Il s’épuise vite et doit attraper sa proie en quelques secondes.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-27', 8, 'À quoi sert la mélanine, qui donne sa couleur à la peau ?', '[{"id": "qdj-27-a", "libelle": "À protéger la peau des rayons du soleil"}, {"id": "qdj-27-b", "libelle": "À digérer les aliments"}, {"id": "qdj-27-c", "libelle": "À respirer"}]'::jsonb, 'qdj-27-a', 'Plus la peau contient de mélanine, plus elle est foncée et mieux elle résiste aux rayons ultraviolets. La peau foncée est une adaptation au fort soleil d’Afrique.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-43', 9, '« Lucy », l’un des fossiles les plus célèbres du monde, a été découverte :', '[{"id": "qdj-43-a", "libelle": "En Éthiopie"}, {"id": "qdj-43-b", "libelle": "En France"}, {"id": "qdj-43-c", "libelle": "En Chine"}]'::jsonb, 'qdj-43-a', 'Lucy a été trouvée en 1974 et elle a environ 3,2 millions d’années. Ses os montrent que nos lointains parents marchaient déjà debout sur deux jambes.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-51', 10, 'Il y a combien de temps l’écriture est-elle apparue ?', '[{"id": "qdj-51-a", "libelle": "Environ 500 ans"}, {"id": "qdj-51-b", "libelle": "Environ 5 000 ans"}, {"id": "qdj-51-c", "libelle": "Environ 500 000 ans"}]'::jsonb, 'qdj-51-b', 'Les premières écritures sont nées en Mésopotamie et en Égypte. Avant, et longtemps après, le savoir se transmettait par la parole, comme le font les griots.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-04', 11, 'Combien de pays compte l’Afrique ?', '[{"id": "qdj-04-a", "libelle": "48"}, {"id": "qdj-04-b", "libelle": "54"}, {"id": "qdj-04-c", "libelle": "60"}]'::jsonb, 'qdj-04-b', 'L’Afrique compte 54 États reconnus par les Nations unies. C’est le continent qui a le plus de pays.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-38', 12, 'Wole Soyinka est le premier Africain à avoir reçu :', '[{"id": "qdj-38-a", "libelle": "Le prix Nobel de littérature"}, {"id": "qdj-38-b", "libelle": "Une médaille d’or olympique"}, {"id": "qdj-38-c", "libelle": "Le Ballon d’or"}]'::jsonb, 'qdj-38-a', 'Cet écrivain nigérian, auteur de pièces de théâtre, de poèmes et de romans, a reçu le prix Nobel en 1986.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-59', 13, 'Que faut-il faire en premier en cas de petite brûlure ?', '[{"id": "qdj-59-a", "libelle": "Mettre du dentifrice"}, {"id": "qdj-59-b", "libelle": "Mettre de l’huile"}, {"id": "qdj-59-c", "libelle": "Faire couler de l’eau fraîche dessus pendant au moins dix minutes"}]'::jsonb, 'qdj-59-c', 'L’eau fraîche arrête la chaleur qui continue d’abîmer la peau. Le dentifrice, l’huile ou le beurre gardent la chaleur et peuvent infecter la plaie. Une brûlure grande ou profonde se montre au centre de santé.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-40', 14, 'Lequel de ces aliments apporte au corps de bonnes bactéries vivantes ?', '[{"id": "qdj-40-a", "libelle": "Le lait caillé ou le yaourt"}, {"id": "qdj-40-b", "libelle": "Le soda"}, {"id": "qdj-40-c", "libelle": "Les bonbons"}]'::jsonb, 'qdj-40-a', 'Le lait caillé est fermenté : de bonnes bactéries rendent le lait acide et épais. Beaucoup d’aliments africains sont préparés par fermentation.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-13', 15, 'Quelle est la plus haute montagne d’Afrique ?', '[{"id": "qdj-13-a", "libelle": "Le mont Kenya"}, {"id": "qdj-13-b", "libelle": "Le Kilimandjaro"}, {"id": "qdj-13-c", "libelle": "Le mont Cameroun"}]'::jsonb, 'qdj-13-b', 'Le Kilimandjaro, en Tanzanie, culmine à 5 895 mètres. Son sommet porte de la neige alors qu’il se trouve près de l’équateur.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-22', 16, 'Depuis combien de temps notre espèce, Homo sapiens, existe-t-elle ?', '[{"id": "qdj-22-a", "libelle": "Environ 6 000 ans"}, {"id": "qdj-22-b", "libelle": "Environ 300 000 ans"}, {"id": "qdj-22-c", "libelle": "Environ 65 millions d’années"}]'::jsonb, 'qdj-22-b', 'Les plus anciens fossiles connus d’Homo sapiens ont été trouvés à Djebel Irhoud, au Maroc. La Terre, elle, a environ 4,5 milliards d’années : l’humain est arrivé très tard.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-55', 17, 'Qui était Imhotep ?', '[{"id": "qdj-55-a", "libelle": "Un soldat romain"}, {"id": "qdj-55-b", "libelle": "Un roi du Ghana"}, {"id": "qdj-55-c", "libelle": "L’architecte de la première grande pyramide de pierre d’Égypte"}]'::jsonb, 'qdj-55-c', 'Vers 2650 avant notre ère, Imhotep a conçu la pyramide à degrés de Djéser, à Saqqarah. Les Égyptiens l’ont ensuite honoré aussi comme un grand guérisseur.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-50', 18, 'Le Dr Jean-Jacques Muyembe, de la RD Congo, est connu pour ses travaux sur quelle maladie ?', '[{"id": "qdj-50-a", "libelle": "Ebola"}, {"id": "qdj-50-b", "libelle": "Le diabète"}, {"id": "qdj-50-c", "libelle": "Les caries"}]'::jsonb, 'qdj-50-a', 'Il a fait partie des premiers scientifiques à étudier l’épidémie d’Ebola de 1976, puis il a contribué à mettre au point un traitement qui sauve des vies. La science faite en Afrique a résolu un problème africain.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-57', 19, 'Le Ghanéen Kofi Annan a été :', '[{"id": "qdj-57-a", "libelle": "Secrétaire général des Nations unies"}, {"id": "qdj-57-b", "libelle": "Champion du monde de boxe"}, {"id": "qdj-57-c", "libelle": "Empereur du Mali"}]'::jsonb, 'qdj-57-a', 'Il a dirigé l’ONU de 1997 à 2006 et reçu le prix Nobel de la paix en 2001.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-03', 20, 'Comment attrape-t-on le paludisme ?', '[{"id": "qdj-03-a", "libelle": "Par la piqûre d’un moustique infecté"}, {"id": "qdj-03-b", "libelle": "Par l’air frais de la nuit"}, {"id": "qdj-03-c", "libelle": "En mangeant trop de mangues"}]'::jsonb, 'qdj-03-a', 'Le paludisme est causé par un parasite, le Plasmodium, transmis par le moustique anophèle femelle. Dormir sous une moustiquaire imprégnée et supprimer les eaux stagnantes protègent toute la famille.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-33', 21, 'Quel pays possède les plus grandes réserves de bauxite au monde ?', '[{"id": "qdj-33-a", "libelle": "La Guinée"}, {"id": "qdj-33-b", "libelle": "Le Japon"}, {"id": "qdj-33-c", "libelle": "La France"}]'::jsonb, 'qdj-33-a', 'La bauxite est la roche rouge qui sert à fabriquer l’aluminium des casseroles, des avions et des canettes. Connaître les richesses de son pays, c’est aussi savoir les défendre.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-09', 22, 'Qui était Kwame Nkrumah ?', '[{"id": "qdj-09-a", "libelle": "Le premier président du Ghana"}, {"id": "qdj-09-b", "libelle": "Un roi zoulou"}, {"id": "qdj-09-c", "libelle": "Un explorateur portugais"}]'::jsonb, 'qdj-09-a', 'Nkrumah a conduit le Ghana à l’indépendance en 1957. Il défendait le panafricanisme, c’est-à-dire l’unité des peuples africains.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-44', 23, 'Combien d’années Nelson Mandela a-t-il passées en prison ?', '[{"id": "qdj-44-a", "libelle": "7 ans"}, {"id": "qdj-44-b", "libelle": "17 ans"}, {"id": "qdj-44-c", "libelle": "27 ans"}]'::jsonb, 'qdj-44-c', 'Mandela a été emprisonné pour avoir combattu l’apartheid, le système de séparation raciale en Afrique du Sud. Libéré en 1990, il est devenu en 1994 le premier président noir du pays. Il a choisi la réconciliation plutôt que la vengeance.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-48', 24, 'Quel est le plus grand pays d’Afrique par la superficie ?', '[{"id": "qdj-48-a", "libelle": "L’Algérie"}, {"id": "qdj-48-b", "libelle": "Le Nigeria"}, {"id": "qdj-48-c", "libelle": "Le Sénégal"}]'::jsonb, 'qdj-48-a', 'L’Algérie couvre environ 2,4 millions de km², soit près de dix fois la Guinée. Une grande partie de son territoire est dans le Sahara.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-34', 25, 'À quoi sert un vaccin ?', '[{"id": "qdj-34-a", "libelle": "À guérir tout de suite une maladie déjà grave"}, {"id": "qdj-34-b", "libelle": "À apprendre au corps à se défendre avant la maladie"}, {"id": "qdj-34-c", "libelle": "À donner de la force aux muscles"}]'::jsonb, 'qdj-34-b', 'Le vaccin montre au corps un microbe affaibli ou un morceau de microbe, et le corps apprend à le reconnaître. Grâce à la vaccination, la variole a disparu de la planète en 1980.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-26', 26, 'Miriam Makeba, surnommée « Mama Africa », était :', '[{"id": "qdj-26-a", "libelle": "Une reine d’Angola"}, {"id": "qdj-26-b", "libelle": "Une chanteuse sud-africaine qui a combattu l’apartheid"}, {"id": "qdj-26-c", "libelle": "Une astronaute"}]'::jsonb, 'qdj-26-b', 'Ses chansons ont fait connaître au monde l’injustice de l’apartheid. Chassée de son pays, elle a vécu de nombreuses années en Guinée.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-28', 27, 'Aux XVe et XVIe siècles, Tombouctou, au Mali, était célèbre comme :', '[{"id": "qdj-28-a", "libelle": "Un grand centre de savoir et de livres"}, {"id": "qdj-28-b", "libelle": "Un port de pêche sur l’océan"}, {"id": "qdj-28-c", "libelle": "Une mine de diamants"}]'::jsonb, 'qdj-28-a', 'Des savants venaient de loin pour étudier à Sankoré et dans d’autres écoles. Des milliers de manuscrits d’astronomie, de médecine, de droit et de mathématiques existent encore.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-45', 28, 'La tuberculose touche surtout :', '[{"id": "qdj-45-a", "libelle": "Les dents"}, {"id": "qdj-45-b", "libelle": "Les poumons"}, {"id": "qdj-45-c", "libelle": "Les yeux"}]'::jsonb, 'qdj-45-b', 'Cette maladie est causée par une bactérie qui se transmet par l’air quand un malade tousse. Elle se guérit avec un traitement de plusieurs mois qu’il faut suivre jusqu’au bout.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-29', 29, 'Quel est le plus grand désert chaud du monde ?', '[{"id": "qdj-29-a", "libelle": "Le Kalahari"}, {"id": "qdj-29-b", "libelle": "Le Sahara"}, {"id": "qdj-29-c", "libelle": "Le désert de Gobi"}]'::jsonb, 'qdj-29-b', 'Le Sahara couvre environ 9 millions de km², presque la taille de la Chine. Il y a quelques milliers d’années, il était vert, avec des lacs et des animaux.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-18', 30, 'Quelle planète appelle-t-on la « planète rouge » ?', '[{"id": "qdj-18-a", "libelle": "Mars"}, {"id": "qdj-18-b", "libelle": "Saturne"}, {"id": "qdj-18-c", "libelle": "Neptune"}]'::jsonb, 'qdj-18-a', 'Le sol de Mars est couvert d’oxyde de fer, autrement dit de rouille. C’est ce qui lui donne sa couleur.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-24', 31, 'Quel est le moyen le plus simple d’éviter beaucoup d’infections ?', '[{"id": "qdj-24-a", "libelle": "Prendre des médicaments chaque jour"}, {"id": "qdj-24-b", "libelle": "Se laver les mains au savon"}, {"id": "qdj-24-c", "libelle": "Rester à la maison"}]'::jsonb, 'qdj-24-b', 'Les microbes sont invisibles et voyagent sur nos mains. Se laver au savon avant de manger et après les toilettes réduit d’environ un tiers les maladies diarrhéiques.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-08', 32, 'Quelle était l’espérance de vie moyenne des humains vers l’an 1000 ?', '[{"id": "qdj-08-a", "libelle": "Environ 30 ans"}, {"id": "qdj-08-b", "libelle": "Environ 55 ans"}, {"id": "qdj-08-c", "libelle": "Environ 75 ans"}]'::jsonb, 'qdj-08-a', 'La moyenne était basse surtout parce que beaucoup de bébés et de jeunes enfants mouraient d’infections. Celui qui survivait à l’enfance pouvait souvent atteindre 50 ou 60 ans. L’eau potable, les vaccins et la médecine ont changé cette moyenne.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-42', 33, 'Pourquoi le baobab résiste-t-il si bien à la saison sèche ?', '[{"id": "qdj-42-a", "libelle": "Il garde de l’eau dans son tronc"}, {"id": "qdj-42-b", "libelle": "Il n’a pas de racines"}, {"id": "qdj-42-c", "libelle": "Il dort sous la terre"}]'::jsonb, 'qdj-42-a', 'Son énorme tronc peut contenir des milliers de litres d’eau. Certains baobabs vivent plus de mille ans.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-05', 34, 'Thomas Sankara était :', '[{"id": "qdj-05-a", "libelle": "Un chanteur"}, {"id": "qdj-05-b", "libelle": "Un footballeur"}, {"id": "qdj-05-c", "libelle": "Un président et un révolutionnaire"}]'::jsonb, 'qdj-05-c', 'Sankara a dirigé le Burkina Faso de 1983 à 1987. Il a donné au pays son nom actuel (c’était la Haute-Volta), lancé de grandes campagnes de vaccination et de reboisement et défendu les droits des femmes. Il jouait aussi de la guitare, mais ce n’était pas son métier.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-32', 35, 'Combien de temps la lumière du Soleil met-elle pour atteindre la Terre ?', '[{"id": "qdj-32-a", "libelle": "8 secondes"}, {"id": "qdj-32-b", "libelle": "Environ 8 minutes"}, {"id": "qdj-32-c", "libelle": "8 heures"}]'::jsonb, 'qdj-32-b', 'La lumière parcourt environ 300 000 km par seconde et le Soleil est à environ 150 millions de km. La lumière que tu vois est partie du Soleil il y a 8 minutes.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-46', 36, 'En quelle année un humain a-t-il marché sur la Lune pour la première fois ?', '[{"id": "qdj-46-a", "libelle": "1949"}, {"id": "qdj-46-b", "libelle": "1969"}, {"id": "qdj-46-c", "libelle": "1999"}]'::jsonb, 'qdj-46-b', 'L’Américain Neil Armstrong a posé le pied sur la Lune en juillet 1969, lors de la mission Apollo 11. La Lune est le satellite naturel de la Terre.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-52', 37, 'Qui était Chaka Zoulou ?', '[{"id": "qdj-52-a", "libelle": "Un roi qui a bâti un puissant royaume en Afrique australe au XIXe siècle"}, {"id": "qdj-52-b", "libelle": "Un pharaon d’Égypte"}, {"id": "qdj-52-c", "libelle": "Un navigateur arabe"}]'::jsonb, 'qdj-52-a', 'Chaka a réuni de nombreux clans et transformé l’organisation de son armée. Le royaume zoulou est devenu l’un des plus puissants de la région.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-17', 38, 'En quelle année la Guinée est-elle devenue indépendante ?', '[{"id": "qdj-17-a", "libelle": "1945"}, {"id": "qdj-17-b", "libelle": "1958"}, {"id": "qdj-17-c", "libelle": "1960"}]'::jsonb, 'qdj-17-b', 'Après le « non » au référendum du 28 septembre, la Guinée a proclamé son indépendance le 2 octobre 1958, avec Ahmed Sékou Touré comme premier président. Elle a été la première colonie française d’Afrique subsaharienne à devenir indépendante.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-54', 39, 'Pourquoi utilise-t-on du sel iodé en cuisine ?', '[{"id": "qdj-54-a", "libelle": "Pour que le plat soit plus rouge"}, {"id": "qdj-54-b", "libelle": "Pour éviter le goitre et aider le cerveau à bien se développer"}, {"id": "qdj-54-c", "libelle": "Pour conserver le sel plus longtemps"}]'::jsonb, 'qdj-54-b', 'L’iode est nécessaire à la glande thyroïde, située dans le cou. Sans iode, cette glande gonfle (c’est le goitre) et les enfants apprennent moins bien.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-31', 40, 'La reine Nzinga est restée dans l’histoire parce qu’elle :', '[{"id": "qdj-31-a", "libelle": "A résisté aux Portugais dans l’actuel Angola au XVIIe siècle"}, {"id": "qdj-31-b", "libelle": "A construit les pyramides d’Égypte"}, {"id": "qdj-31-c", "libelle": "A découvert la source du Nil"}]'::jsonb, 'qdj-31-a', 'Nzinga a régné sur les royaumes du Ndongo et du Matamba. Pendant des dizaines d’années, elle a utilisé la diplomatie et la guerre pour protéger son peuple de la conquête et de la traite des esclaves.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-12', 41, 'Qui a fondé l’empire du Mali ?', '[{"id": "qdj-12-a", "libelle": "Soundjata Keïta"}, {"id": "qdj-12-b", "libelle": "Samory Touré"}, {"id": "qdj-12-c", "libelle": "Chaka Zoulou"}]'::jsonb, 'qdj-12-a', 'Soundjata Keïta a vaincu Soumaoro Kanté à la bataille de Kirina vers 1235 et réuni les royaumes mandingues. La tradition situe sa capitale, Niani, dans l’actuelle Guinée.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-16', 42, 'Il y a combien de temps nos ancêtres ont-ils appris à maîtriser le feu ?', '[{"id": "qdj-16-a", "libelle": "Environ 10 000 ans"}, {"id": "qdj-16-b", "libelle": "Environ 100 000 ans"}, {"id": "qdj-16-c", "libelle": "Environ 1 million d’années"}]'::jsonb, 'qdj-16-c', 'Les traces les plus anciennes viennent de la grotte de Wonderwerk, en Afrique du Sud. Cela représente mille millénaires, bien avant l’apparition de notre espèce. Le feu a apporté la chaleur, la protection et la cuisson, qui rend les aliments plus faciles à digérer.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-20', 43, 'Qui était Samory Touré ?', '[{"id": "qdj-20-a", "libelle": "Le premier président de la Guinée indépendante"}, {"id": "qdj-20-b", "libelle": "Le fondateur de l’empire du Wassoulou, qui a résisté à la colonisation française"}, {"id": "qdj-20-c", "libelle": "Un musicien malien"}]'::jsonb, 'qdj-20-b', 'Né vers 1830 dans l’actuelle Guinée, Samory a bâti un empire et combattu l’armée française pendant environ seize ans. Capturé en 1898, il est mort en exil au Gabon en 1900.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-02', 44, 'Combien y a-t-il de planètes dans notre système solaire ?', '[{"id": "qdj-02-a", "libelle": "7"}, {"id": "qdj-02-b", "libelle": "8"}, {"id": "qdj-02-c", "libelle": "12"}]'::jsonb, 'qdj-02-b', 'Mercure, Vénus, la Terre, Mars, Jupiter, Saturne, Uranus et Neptune. Pluton est classée planète naine depuis 2006.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-58', 45, 'Qu’est-ce que l’os d’Ishango, trouvé en RD Congo ?', '[{"id": "qdj-58-a", "libelle": "Une dent de dinosaure"}, {"id": "qdj-58-b", "libelle": "Un os gravé de séries d’encoches, l’un des plus anciens outils pour compter"}, {"id": "qdj-58-c", "libelle": "Une flûte ancienne"}]'::jsonb, 'qdj-58-b', 'Il a environ 20 000 ans. Les encoches regroupées laissent penser que des habitants d’Afrique centrale comptaient déjà, et peut-être calculaient, bien avant l’écriture.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-11', 46, 'Le Soleil est :', '[{"id": "qdj-11-a", "libelle": "Une planète"}, {"id": "qdj-11-b", "libelle": "Une lune"}, {"id": "qdj-11-c", "libelle": "Une étoile"}]'::jsonb, 'qdj-11-c', 'Le Soleil est une énorme boule de gaz brûlant qui produit sa propre lumière. Les étoiles que l’on voit la nuit sont d’autres soleils, beaucoup plus lointains.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-49', 47, 'Quels aliments nourrissent le mieux les bonnes bactéries de l’intestin ?', '[{"id": "qdj-49-a", "libelle": "Les boissons sucrées"}, {"id": "qdj-49-b", "libelle": "Les fritures"}, {"id": "qdj-49-c", "libelle": "Les haricots, les légumes, les fruits et les céréales complètes comme le mil et le fonio"}]'::jsonb, 'qdj-49-c', 'Ces aliments sont riches en fibres. Nous ne digérons pas les fibres nous-mêmes, mais nos bactéries le font et produisent des substances qui protègent l’intestin.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-01', 48, 'Qui était Mansa Moussa ?', '[{"id": "qdj-01-a", "libelle": "Un célèbre architecte égyptien"}, {"id": "qdj-01-b", "libelle": "L’empereur du Mali au XIVe siècle"}, {"id": "qdj-01-c", "libelle": "Un résistant sud-africain"}]'::jsonb, 'qdj-01-b', 'Mansa Moussa a régné sur le Mali d’environ 1312 à 1337. Lors de son pèlerinage à La Mecque en 1324, il a distribué tellement d’or au Caire que son prix a baissé pendant des années. On le présente souvent comme l’homme le plus riche de l’histoire.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-60', 49, 'Qu’est-ce que le Grand Zimbabwe ?', '[{"id": "qdj-60-a", "libelle": "Une grande cité de pierre bâtie entre le XIe et le XVe siècle"}, {"id": "qdj-60-b", "libelle": "Un fleuve d’Afrique australe"}, {"id": "qdj-60-c", "libelle": "Une chaîne de montagnes"}]'::jsonb, 'qdj-60-a', 'Ses hauts murs de pierre ont été montés sans mortier par les ancêtres des Shona. La ville, enrichie par le commerce de l’or, a donné son nom au Zimbabwe actuel.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-23', 50, 'Qui était Patrice Lumumba ?', '[{"id": "qdj-23-a", "libelle": "Le premier Premier ministre du Congo indépendant"}, {"id": "qdj-23-b", "libelle": "Un empereur d’Éthiopie"}, {"id": "qdj-23-c", "libelle": "Un savant égyptien"}]'::jsonb, 'qdj-23-a', 'Lumumba a mené le Congo à l’indépendance en 1960. Il a été assassiné en 1961 et reste un symbole de la lutte pour la liberté en Afrique.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-37', 51, 'Quel est le pays le plus peuplé d’Afrique ?', '[{"id": "qdj-37-a", "libelle": "L’Égypte"}, {"id": "qdj-37-b", "libelle": "L’Éthiopie"}, {"id": "qdj-37-c", "libelle": "Le Nigeria"}]'::jsonb, 'qdj-37-c', 'Le Nigeria compte plus de 200 millions d’habitants. Environ un Africain sur six est nigérian.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-15', 52, 'Wangari Maathai a reçu le prix Nobel de la paix en 2004 pour :', '[{"id": "qdj-15-a", "libelle": "L’invention d’un vaccin"}, {"id": "qdj-15-b", "libelle": "La plantation d’arbres et la défense de l’environnement et de la démocratie"}, {"id": "qdj-15-c", "libelle": "Le commandement d’une armée"}]'::jsonb, 'qdj-15-b', 'Cette biologiste kényane a fondé en 1977 le Mouvement de la ceinture verte, qui a planté des dizaines de millions d’arbres. Elle est la première Africaine à avoir reçu ce prix.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-56', 53, 'Comment s’appelle notre galaxie ?', '[{"id": "qdj-56-a", "libelle": "La Voie lactée"}, {"id": "qdj-56-b", "libelle": "Andromède"}, {"id": "qdj-56-c", "libelle": "La Grande Ourse"}]'::jsonb, 'qdj-56-a', 'La Voie lactée contient des centaines de milliards d’étoiles, dont le Soleil. Par nuit bien noire, on la voit comme une bande blanche dans le ciel.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-36', 54, 'Sur quel continent les premiers humains sont-ils apparus ?', '[{"id": "qdj-36-a", "libelle": "L’Asie"}, {"id": "qdj-36-b", "libelle": "L’Europe"}, {"id": "qdj-36-c", "libelle": "L’Afrique"}]'::jsonb, 'qdj-36-c', 'Les fossiles et l’ADN désignent tous deux l’Afrique. Tous les humains d’aujourd’hui descendent d’ancêtres africains : c’est pourquoi on appelle l’Afrique le berceau de l’humanité.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-25', 55, 'Quelle est la plus grande planète du système solaire ?', '[{"id": "qdj-25-a", "libelle": "Jupiter"}, {"id": "qdj-25-b", "libelle": "La Terre"}, {"id": "qdj-25-c", "libelle": "Mars"}]'::jsonb, 'qdj-25-a', 'Jupiter est une géante gazeuse. Elle pourrait contenir plus de 1 300 fois la Terre.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-19', 56, 'Quel fruit africain est très riche en vitamine C ?', '[{"id": "qdj-19-a", "libelle": "La noix de coco"}, {"id": "qdj-19-b", "libelle": "L’avocat"}, {"id": "qdj-19-c", "libelle": "Le pain de singe, fruit du baobab"}]'::jsonb, 'qdj-19-c', 'La pulpe du fruit du baobab contient plusieurs fois plus de vitamine C que l’orange. La vitamine C aide le corps à se défendre et à cicatriser.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-07', 57, 'Dans quel pays le fleuve Niger prend-il sa source ?', '[{"id": "qdj-07-a", "libelle": "Au Mali"}, {"id": "qdj-07-b", "libelle": "En Guinée"}, {"id": "qdj-07-c", "libelle": "Au Nigeria"}]'::jsonb, 'qdj-07-b', 'Le Niger naît en Guinée, dans la région de Faranah, puis traverse le Mali, le Niger et le Nigeria sur environ 4 200 km. On appelle la Guinée le « château d’eau de l’Afrique de l’Ouest ».') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-35', 58, 'Qui était Cheikh Anta Diop ?', '[{"id": "qdj-35-a", "libelle": "Un historien et physicien sénégalais"}, {"id": "qdj-35-b", "libelle": "Un romancier nigérian"}, {"id": "qdj-35-c", "libelle": "Un marathonien kényan"}]'::jsonb, 'qdj-35-a', 'Diop (1923-1986) a défendu l’idée que l’Égypte ancienne était une civilisation africaine et a créé un laboratoire de datation au carbone 14 à Dakar. L’université de Dakar porte son nom.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-06', 59, 'Combien d’os compte le squelette d’un adulte ?', '[{"id": "qdj-06-a", "libelle": "106"}, {"id": "qdj-06-b", "libelle": "206"}, {"id": "qdj-06-c", "libelle": "306"}]'::jsonb, 'qdj-06-b', 'Un bébé naît avec environ 300 os, dont certains se soudent en grandissant. Le lait, le poisson et le soleil aident à garder des os solides.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-39', 60, 'Pourquoi y a-t-il le jour et la nuit ?', '[{"id": "qdj-39-a", "libelle": "Le Soleil s’éteint la nuit"}, {"id": "qdj-39-b", "libelle": "Les nuages cachent le Soleil"}, {"id": "qdj-39-c", "libelle": "La Terre tourne sur elle-même"}]'::jsonb, 'qdj-39-c', 'La Terre fait un tour complet en 24 heures. Le côté tourné vers le Soleil a le jour, l’autre côté a la nuit.') on conflict (id) do nothing;

-- --- Les trois quiz ---------------------------------------------------------

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values ('culture-generale-1', null, 'Afrique, humanité, espace et santé · série 1', 'QA', null, '', 'PUBLISHED', 'PUBLIC') on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('culture-generale-1-01', 'culture-generale-1', 1, 30, 'Le Malien Cheikh Modibo Diarra a travaillé à la NASA comme :'),
  ('culture-generale-1-02', 'culture-generale-1', 2, 30, 'Quelle est la planète la plus chaude du système solaire ?'),
  ('culture-generale-1-03', 'culture-generale-1', 3, 30, 'Où se trouvait l’ancien empire du Ghana, aussi appelé Wagadou ?'),
  ('culture-generale-1-04', 'culture-generale-1', 4, 30, 'Que faire après la morsure d’un chien inconnu ?'),
  ('culture-generale-1-05', 'culture-generale-1', 5, 30, 'Ellen Johnson Sirleaf est la première femme :'),
  ('culture-generale-1-06', 'culture-generale-1', 6, 30, 'Quelle part du corps humain est faite d’eau ?'),
  ('culture-generale-1-07', 'culture-generale-1', 7, 30, 'Quel est le plus grand lac d’Afrique ?'),
  ('culture-generale-1-08', 'culture-generale-1', 8, 30, 'Qu’est-ce que la charte du Manden, proclamée à Kouroukan Fouga ?'),
  ('culture-generale-1-09', 'culture-generale-1', 9, 30, 'Combien de temps la Terre met-elle pour faire le tour du Soleil ?'),
  ('culture-generale-1-10', 'culture-generale-1', 10, 30, 'Lequel est le plus petit ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('culture-generale-1-01-1', 'culture-generale-1-01', 1, 'Cuisinier des astronautes', false),
  ('culture-generale-1-01-2', 'culture-generale-1-01', 2, 'Navigateur chargé de guider des sondes vers d’autres planètes', true),
  ('culture-generale-1-01-3', 'culture-generale-1-01', 3, 'Peintre de fusées', false),
  ('culture-generale-1-02-1', 'culture-generale-1-02', 1, 'Mercure', false),
  ('culture-generale-1-02-2', 'culture-generale-1-02', 2, 'Vénus', true),
  ('culture-generale-1-02-3', 'culture-generale-1-02', 3, 'Mars', false),
  ('culture-generale-1-03-1', 'culture-generale-1-03', 1, 'Dans le Ghana actuel', false),
  ('culture-generale-1-03-2', 'culture-generale-1-03', 2, 'Entre la Mauritanie et le Mali actuels', true),
  ('culture-generale-1-03-3', 'culture-generale-1-03', 3, 'En Égypte', false),
  ('culture-generale-1-04-1', 'culture-generale-1-04', 1, 'Attendre de voir si la plaie guérit', false),
  ('culture-generale-1-04-2', 'culture-generale-1-04', 2, 'Mettre de la terre sur la plaie', false),
  ('culture-generale-1-04-3', 'culture-generale-1-04', 3, 'Laver longuement la plaie à l’eau et au savon, puis aller vite au centre de santé', true),
  ('culture-generale-1-05-1', 'culture-generale-1-05', 1, 'Élue présidente d’un pays africain', true),
  ('culture-generale-1-05-2', 'culture-generale-1-05', 2, 'À avoir marché sur la Lune', false),
  ('culture-generale-1-05-3', 'culture-generale-1-05', 3, 'À avoir traversé le Sahara à pied', false),
  ('culture-generale-1-06-1', 'culture-generale-1-06', 1, 'Environ 10 %', false),
  ('culture-generale-1-06-2', 'culture-generale-1-06', 2, 'Environ 60 %', true),
  ('culture-generale-1-06-3', 'culture-generale-1-06', 3, 'Environ 95 %', false),
  ('culture-generale-1-07-1', 'culture-generale-1-07', 1, 'Le lac Tchad', false),
  ('culture-generale-1-07-2', 'culture-generale-1-07', 2, 'Le lac Victoria', true),
  ('culture-generale-1-07-3', 'culture-generale-1-07', 3, 'Le lac Volta', false),
  ('culture-generale-1-08-1', 'culture-generale-1-08', 1, 'Un ensemble de règles de vie de l’empire du Mali, vers 1236', true),
  ('culture-generale-1-08-2', 'culture-generale-1-08', 2, 'Une chanson de mariage', false),
  ('culture-generale-1-08-3', 'culture-generale-1-08', 3, 'Un traité de commerce avec l’Europe', false),
  ('culture-generale-1-09-1', 'culture-generale-1-09', 1, '24 heures', false),
  ('culture-generale-1-09-2', 'culture-generale-1-09', 2, '30 jours', false),
  ('culture-generale-1-09-3', 'culture-generale-1-09', 3, 'Environ 365 jours', true),
  ('culture-generale-1-10-1', 'culture-generale-1-10', 1, 'Un virus', true),
  ('culture-generale-1-10-2', 'culture-generale-1-10', 2, 'Une bactérie', false),
  ('culture-generale-1-10-3', 'culture-generale-1-10', 3, 'Un grain de sable', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values ('culture-generale-2', null, 'Afrique, humanité, espace et santé · série 2', 'QA', null, '', 'PUBLISHED', 'PUBLIC') on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('culture-generale-2-01', 'culture-generale-2', 1, 30, 'Qui était Amílcar Cabral ?'),
  ('culture-generale-2-02', 'culture-generale-2', 2, 30, 'Quelle est la plus grande île d’Afrique ?'),
  ('culture-generale-2-03', 'culture-generale-2', 3, 30, 'Il y a combien de temps les humains ont-ils commencé à cultiver la terre ?'),
  ('culture-generale-2-04', 'culture-generale-2', 4, 30, 'Les églises de Lalibela, en Éthiopie, sont célèbres parce qu’elles sont :'),
  ('culture-generale-2-05', 'culture-generale-2', 5, 30, 'Le premier antibiotique, la pénicilline, vient :'),
  ('culture-generale-2-06', 'culture-generale-2', 6, 30, 'À 14 ans, le Malawien William Kamkwamba a construit :'),
  ('culture-generale-2-07', 'culture-generale-2', 7, 30, 'Quel est le point culminant de la Guinée ?'),
  ('culture-generale-2-08', 'culture-generale-2', 8, 30, 'Que s’est-il passé à la conférence de Berlin, en 1884-1885 ?'),
  ('culture-generale-2-09', 'culture-generale-2', 9, 30, 'Quel est le plus gros animal terrestre ?'),
  ('culture-generale-2-10', 'culture-generale-2', 10, 30, 'Qui était Yaa Asantewaa ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('culture-generale-2-01-1', 'culture-generale-2-01', 1, 'Un ingénieur agronome qui a mené la lutte pour l’indépendance de la Guinée-Bissau et du Cap-Vert', true),
  ('culture-generale-2-01-2', 'culture-generale-2-01', 2, 'Un chanteur angolais', false),
  ('culture-generale-2-01-3', 'culture-generale-2-01', 3, 'Un roi du Dahomey', false),
  ('culture-generale-2-02-1', 'culture-generale-2-02', 1, 'Zanzibar', false),
  ('culture-generale-2-02-2', 'culture-generale-2-02', 2, 'Madagascar', true),
  ('culture-generale-2-02-3', 'culture-generale-2-02', 3, 'L’île Maurice', false),
  ('culture-generale-2-03-1', 'culture-generale-2-03', 1, 'Environ 1 000 ans', false),
  ('culture-generale-2-03-2', 'culture-generale-2-03', 2, 'Environ 10 000 ans', true),
  ('culture-generale-2-03-3', 'culture-generale-2-03', 3, 'Environ 1 million d’années', false),
  ('culture-generale-2-04-1', 'culture-generale-2-04', 1, 'Taillées d’un seul bloc dans la roche', true),
  ('culture-generale-2-04-2', 'culture-generale-2-04', 2, 'Recouvertes d’or', false),
  ('culture-generale-2-04-3', 'culture-generale-2-04', 3, 'Construites sous l’eau', false),
  ('culture-generale-2-05-1', 'culture-generale-2-05', 1, 'D’un venin de serpent', false),
  ('culture-generale-2-05-2', 'culture-generale-2-05', 2, 'D’une moisissure', true),
  ('culture-generale-2-05-3', 'culture-generale-2-05', 3, 'D’un métal', false),
  ('culture-generale-2-06-1', 'culture-generale-2-06', 1, 'Une éolienne avec de la ferraille, pour donner de l’électricité à sa famille', true),
  ('culture-generale-2-06-2', 'culture-generale-2-06', 2, 'Un avion en bois', false),
  ('culture-generale-2-06-3', 'culture-generale-2-06', 3, 'Un pont sur le fleuve Zambèze', false),
  ('culture-generale-2-07-1', 'culture-generale-2-07', 1, 'Le mont Kakoulima', false),
  ('culture-generale-2-07-2', 'culture-generale-2-07', 2, 'Le mont Loura', false),
  ('culture-generale-2-07-3', 'culture-generale-2-07', 3, 'Le mont Nimba', true),
  ('culture-generale-2-08-1', 'culture-generale-2-08', 1, 'Les pays africains ont créé une monnaie commune', false),
  ('culture-generale-2-08-2', 'culture-generale-2-08', 2, 'Les puissances européennes se sont partagé l’Afrique', true),
  ('culture-generale-2-08-3', 'culture-generale-2-08', 3, 'L’esclavage a été aboli dans le monde', false),
  ('culture-generale-2-09-1', 'culture-generale-2-09', 1, 'L’éléphant d’Afrique', true),
  ('culture-generale-2-09-2', 'culture-generale-2-09', 2, 'La girafe', false),
  ('culture-generale-2-09-3', 'culture-generale-2-09', 3, 'L’hippopotame', false),
  ('culture-generale-2-10-1', 'culture-generale-2-10', 1, 'Une chanteuse malienne', false),
  ('culture-generale-2-10-2', 'culture-generale-2-10', 2, 'Une reine mère ashanti qui a mené la guerre contre les Britanniques en 1900', true),
  ('culture-generale-2-10-3', 'culture-generale-2-10', 3, 'Une savante égyptienne', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values ('culture-generale-3', null, 'Afrique, humanité, espace et santé · série 3', 'QA', null, '', 'PUBLISHED', 'PUBLIC') on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('culture-generale-3-01', 'culture-generale-3', 1, 30, 'Quel pays compte le plus de pyramides ?'),
  ('culture-generale-3-02', 'culture-generale-3', 2, 30, 'Environ combien de langues parle-t-on en Afrique ?'),
  ('culture-generale-3-03', 'culture-generale-3', 3, 30, 'Dans quel pays a eu lieu la première greffe du cœur humain, en 1967 ?'),
  ('culture-generale-3-04', 'culture-generale-3', 4, 30, 'Le Burkinabè Francis Kéré est célèbre comme :'),
  ('culture-generale-3-05', 'culture-generale-3', 5, 30, 'Qui a écrit le roman « Le monde s’effondre » ?'),
  ('culture-generale-3-06', 'culture-generale-3', 6, 30, 'Dans quelle ville se trouve le siège de l’Union africaine ?'),
  ('culture-generale-3-07', 'culture-generale-3', 7, 30, 'Comment s’appelle l’écriture de l’Égypte ancienne ?'),
  ('culture-generale-3-08', 'culture-generale-3', 8, 30, 'L’île de Gorée, au Sénégal, est un lieu de mémoire :'),
  ('culture-generale-3-09', 'culture-generale-3', 9, 30, 'Le Dr Denis Mukwege a reçu le prix Nobel de la paix en 2018 parce qu’il :'),
  ('culture-generale-3-10', 'culture-generale-3', 10, 30, 'Qui était l’Askia Mohammed ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('culture-generale-3-01-1', 'culture-generale-3-01', 1, 'L’Égypte', false),
  ('culture-generale-3-01-2', 'culture-generale-3-01', 2, 'Le Soudan', true),
  ('culture-generale-3-01-3', 'culture-generale-3-01', 3, 'Le Mexique', false),
  ('culture-generale-3-02-1', 'culture-generale-3-02', 1, '50', false),
  ('culture-generale-3-02-2', 'culture-generale-3-02', 2, '500', false),
  ('culture-generale-3-02-3', 'culture-generale-3-02', 3, 'Plus de 2 000', true),
  ('culture-generale-3-03-1', 'culture-generale-3-03', 1, 'Les États-Unis', false),
  ('culture-generale-3-03-2', 'culture-generale-3-03', 2, 'L’Afrique du Sud', true),
  ('culture-generale-3-03-3', 'culture-generale-3-03', 3, 'La France', false),
  ('culture-generale-3-04-1', 'culture-generale-3-04', 1, 'Architecte', true),
  ('culture-generale-3-04-2', 'culture-generale-3-04', 2, 'Astronaute', false),
  ('culture-generale-3-04-3', 'culture-generale-3-04', 3, 'Boxeur', false),
  ('culture-generale-3-05-1', 'culture-generale-3-05', 1, 'Chinua Achebe', true),
  ('culture-generale-3-05-2', 'culture-generale-3-05', 2, 'Nelson Mandela', false),
  ('culture-generale-3-05-3', 'culture-generale-3-05', 3, 'Kwame Nkrumah', false),
  ('culture-generale-3-06-1', 'culture-generale-3-06', 1, 'Dakar', false),
  ('culture-generale-3-06-2', 'culture-generale-3-06', 2, 'Le Caire', false),
  ('culture-generale-3-06-3', 'culture-generale-3-06', 3, 'Addis-Abeba', true),
  ('culture-generale-3-07-1', 'culture-generale-3-07', 1, 'L’alphabet latin', false),
  ('culture-generale-3-07-2', 'culture-generale-3-07', 2, 'Les hiéroglyphes', true),
  ('culture-generale-3-07-3', 'culture-generale-3-07', 3, 'Le braille', false),
  ('culture-generale-3-08-1', 'culture-generale-3-08', 1, 'De la traite des esclaves', true),
  ('culture-generale-3-08-2', 'culture-generale-3-08', 2, 'De la découverte du feu', false),
  ('culture-generale-3-08-3', 'culture-generale-3-08', 3, 'Du premier vol en avion', false),
  ('culture-generale-3-09-1', 'culture-generale-3-09', 1, 'A inventé un téléphone', false),
  ('culture-generale-3-09-2', 'culture-generale-3-09', 2, 'Soigne les femmes victimes des violences de la guerre en RD Congo', true),
  ('culture-generale-3-09-3', 'culture-generale-3-09', 3, 'A gagné une élection', false),
  ('culture-generale-3-10-1', 'culture-generale-3-10', 1, 'Un empereur songhaï dont la capitale était Gao', true),
  ('culture-generale-3-10-2', 'culture-generale-3-10', 2, 'Un explorateur anglais', false),
  ('culture-generale-3-10-3', 'culture-generale-3-10', 3, 'Un pharaon', false)
on conflict (id) do nothing;

commit;
