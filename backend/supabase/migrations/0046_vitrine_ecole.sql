-- Ce qu'une ecole et un professeur voient de leur vitrine.
--
-- === Pourquoi cette migration ===========================================
--
-- Le tableau de bord d'un etablissement portait trois chiffres : postes
-- pourvus, en attente, cout mensuel. Retires le 25/10, et la raison est
-- juste : un directeur qui ouvre son application le matin sait ce que ses
-- contrats lui coutent — il les a signes.
--
-- Ce qu'il ne sait pas, c'est **si on le voit**. Cinq chiffres repondent a
-- cela, et deux n'existaient dans aucune table :
--
--   vues des mises en avant   `promotions.views`, posee par 0041
--   nouveaux professeurs      `work_contracts.created_at`, une requete
--   nouveaux eleves           `enrolment_requests`, une requete
--   vues du profil            RIEN
--   clics sur une mise en avant   RIEN
--
-- Et le meme manque cote professeur. Un professeur voit deja les vues de ses
-- cours — `video_courses.view_count`, posee par 0042 — mais **pas les
-- consultations de sa fiche**, qui sont pourtant ce qui precede une
-- reservation. Les deux comptent, et pas pour la meme raison : un cours vu
-- est un cours peut-etre achete, une fiche consultee est un professeur qu'on
-- hesite a contacter.
--
-- Les deux derniers arrivent ici. Et une bascule prive/public sur les mises
-- en avant, qui n'avait pas de colonne.
--
-- === Les trois regles arretees le 25/10 =================================
--
-- 1. **Une vue, une personne, un jour.** Comme `course_views` (0042) et
--    `promotion_views` (0041). La cle primaire porte la regle : une deuxieme
--    lecture le meme jour ne leve pas, elle ne compte pas.
--
-- 2. **Trente jours**, et non le mois civil, pour « nouveaux ». Un directeur
--    qui ouvre son application le 2 du mois verrait deux jours d'activite et
--    croirait que tout s'est arrete. Une fenetre glissante dit toujours la
--    meme duree.
--
-- 3. **Prive par defaut.** Un defaut qui publie se decouvre trop tard, et
--    une ecole qui partage un conseil de classe a ses parents n'a pas
--    demande que la ville entiere le lise.
--
-- Le jour est en UTC, et Conakry est sur UTC : la frontiere de journee de la
-- base est donc celle de la personne qui regarde. C'est une chance, pas une
-- approximation — le jour ou le produit servira un autre fuseau, ces lignes
-- devront changer, et ce commentaire est la pour le dire.

-- === 1. Prive ou public =================================================
--
-- `PRIVATE` par defaut, et c'est le seul defaut defendable : une colonne
-- ajoutee a `PUBLIC` publierait d'un coup toutes les mises en avant
-- existantes, sans que personne ne l'ait demande.
--
-- « Public » veut dire : visible par les eleves et les professeurs **hors
-- des relations de l'etablissement**. « Prive » ne veut donc pas dire
-- invisible — ca veut dire visible par ses professeurs sous contrat et les
-- familles dont un enfant y est inscrit. Le flux applique cette portee ;
-- cette colonne ne fait que la declarer.

alter table promotions
  add column if not exists visibility text not null default 'PRIVATE'
    check (visibility in ('PRIVATE', 'PUBLIC'));

comment on column promotions.visibility is
  'PRIVATE : visible par les professeurs sous contrat et les familles inscrites. PUBLIC : visible par tout le monde. Prive par defaut, parce qu''un defaut qui publie se decouvre trop tard.';

-- === 2. Les deux compteurs ==============================================
--
-- Des colonnes sur la ligne, tenues par declencheur, et non des `count(*)`
-- a la lecture. Trois raisons, les memes qu'en 0042 :
--
--   * le tableau de bord les lit a chaque ouverture, et un `count(*)` sur
--     une table qui grossit ralentit sans que personne ne sache pourquoi ;
--   * un declencheur compte **ce qui est arrive**, pas ce qu'un appelant a
--     pense a signaler — un chemin qui oublie l'incrementation laisserait le
--     compteur sous sa source, pour toujours ;
--   * et un nombre trop petit se lit comme « personne ne regarde », ce qui
--     est exactement le message qu'une ecole qui paie ne doit pas recevoir a
--     tort.

alter table institutions
  add column if not exists profile_view_count integer not null default 0
    check (profile_view_count >= 0);

comment on column institutions.profile_view_count is
  'Vues de la fiche publique : une par personne et par jour. Tenue par declencheur depuis institution_profile_views.';

alter table teachers
  add column if not exists profile_view_count integer not null default 0
    check (profile_view_count >= 0);

comment on column teachers.profile_view_count is
  'Vues de la fiche publique : une par personne et par jour. Tenue par declencheur depuis teacher_profile_views.';

alter table promotions
  add column if not exists click_count integer not null default 0
    check (click_count >= 0);

comment on column promotions.click_count is
  'Clics sur la mise en avant : une par personne et par jour. Un clic est l''ouverture de la fiche de l''etablissement depuis l''affiche — pas son affichage, que `views` compte deja.';

-- === 3. Les vues de la fiche ============================================
--
-- `viewer_id` n'est pas nullable, et c'est un choix qui coute : un visiteur
-- sans compte ne sera donc pas compte. L'alternative — une empreinte
-- d'appareil ou d'adresse — permettrait de compter plus, et obligerait a
-- conserver de quoi reconnaitre quelqu'un qui n'a rien demande.
--
-- Une ecole a besoin d'un ordre de grandeur pour savoir si sa mise en avant
-- sert. Elle n'a pas besoin qu'on pistes les anonymes pour l'obtenir.

create table if not exists institution_profile_views (
  institution_id text not null references institutions (id) on delete cascade,
  viewer_id      uuid not null references profiles (id) on delete cascade,
  viewed_on      date not null default (now() at time zone 'UTC')::date,
  created_at     timestamptz not null default now(),
  primary key (institution_id, viewer_id, viewed_on)
);

-- La question posee est « combien de vues cette ecole a-t-elle eu sur trente
-- jours », pas « qu'a regarde cette personne ». L'index suit la question.
create index if not exists institution_profile_views_ecole_idx
  on institution_profile_views (institution_id, viewed_on);

-- === 3 bis. Les vues de la fiche d'un professeur ========================
--
-- Deux tables et non une table polymorphe `(type, cible_id)`. La seconde
-- aurait l'air plus economique et ne pourrait porter **aucune cle
-- etrangere** : une ligne survivrait a la suppression de la fiche qu'elle
-- compte, et le compteur d'une autre pourrait l'heriter. Ce depot prefere
-- deux tables qui tiennent debout a une qui se maintient a la main.
--
-- Meme regle que pour l'etablissement : une personne, un jour, et aucun
-- visiteur anonyme — c'est la decision du 25/10, et elle se paie en chiffres
-- plus bas que la realite. C'est le bon sens du compromis : un professeur
-- veut savoir si on le regarde, pas qui passe devant sa porte.

create table if not exists teacher_profile_views (
  teacher_id text not null references teachers (id) on delete cascade,
  viewer_id  uuid not null references profiles (id) on delete cascade,
  viewed_on  date not null default (now() at time zone 'UTC')::date,
  created_at timestamptz not null default now(),
  primary key (teacher_id, viewer_id, viewed_on)
);

create index if not exists teacher_profile_views_prof_idx
  on teacher_profile_views (teacher_id, viewed_on);

-- === 4. Les clics sur une mise en avant =================================
--
-- Dedoublonne par personne et par jour, comme les vues. Sans cela, une
-- affiche ouverte cinq fois par la meme personne vaudrait cinq clics, et le
-- rapport d'une ecole mesurerait l'hesitation d'un parent plutot que
-- l'interet de cinq.
--
-- `promotion_id` et non `(promotion, institution)` : la promotion porte deja
-- son etablissement, et le repeter ici creerait deux sources pour un fait.

create table if not exists promotion_clicks (
  promotion_id text not null references promotions (id) on delete cascade,
  viewer_id    uuid not null references profiles (id) on delete cascade,
  clicked_on   date not null default (now() at time zone 'UTC')::date,
  created_at   timestamptz not null default now(),
  primary key (promotion_id, viewer_id, clicked_on)
);

create index if not exists promotion_clicks_promo_idx
  on promotion_clicks (promotion_id, clicked_on);

-- === 5. Qui voit quoi ===================================================
--
-- Les deux tables disent qui a regarde quelle ecole et qui a ouvert quelle
-- affiche. Ce sont souvent des enfants, ou leurs parents.
--
-- Chacun ne lit donc que ses propres lignes, et les totaux passent par les
-- colonnes compteurs. **Une ecole ne voit pas qui l'a regardee** : elle a
-- besoin du combien pour juger ce qu'elle achete, pas du qui — et le lui
-- donner ferait d'un produit scolaire un outil de fichage.
--
-- Meme raisonnement que 0042 pour `course_views` : « un professeur ne voit
-- pas qui a regarde son cours, et c'est voulu ».

alter table institution_profile_views enable row level security;
alter table teacher_profile_views enable row level security;
alter table promotion_clicks enable row level security;

create policy "vue de fiche : chacun les siennes" on institution_profile_views
  for select using (viewer_id = auth.uid());

create policy "vue de prof : chacun les siennes" on teacher_profile_views
  for select using (viewer_id = auth.uid());

create policy "clic : chacun les siens" on promotion_clicks
  for select using (viewer_id = auth.uid());

-- Aucune politique d'ecriture, ni sur l'une ni sur l'autre : tout passe par
-- le Worker, avec la cle de service.
--
-- Ce n'est pas une precaution de principe. La cle anonyme est publique par
-- construction — elle voyage dans l'APK et dans le bundle du site — donc une
-- politique d'insertion ouverte a `authenticated` laisserait n'importe qui
-- gonfler les chiffres d'une ecole, ou ceux d'une concurrente. Les compteurs
-- d'une fonction payante sont precisement ce qu'il ne faut pas laisser
-- ecrire au client.

-- === 6. Les trois fonctions d'enregistrement ============================
--
-- --- Pourquoi des fonctions et non des declencheurs -------------------
--
-- La premiere version de ce fichier posait deux declencheurs `after insert`
-- qui incrementaient le compteur. C'etait le motif de 0042, et il est faux
-- ici : `enregistrer_affichage` (0030) fait l'insertion **et**
-- l'incrementation dans la meme fonction, et rend `false` quand la ligne
-- existait deja.
--
-- Garder les deux motifs aurait compte **chaque vue deux fois** — une fois
-- par la fonction, une fois par le declencheur — et un compteur trop grand
-- se lit comme un succes. Personne ne l'aurait signale.
--
-- --- Pourquoi elles lisent `auth.uid()` -------------------------------
--
-- Aucune ne prend d'identifiant de compte en argument. C'est la garantie qui
-- compte : on ne peut pas leur demander d'enregistrer une vue au nom de
-- quelqu'un d'autre, donc une ecole ne peut pas se fabriquer des visiteurs,
-- ni en fabriquer a une concurrente.
--
-- C'est aussi pourquoi elles doivent rester appelables par `authenticated` :
-- la route les appelle sous le jeton du lecteur, et c'est ce jeton qui
-- designe le visiteur. Voir la section 8, qui corrige un defaut sur ce
-- point precis.

create or replace function enregistrer_vue_ecole(ecole text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  -- Un visiteur sans compte ne compte pas. Decide le 25/10 : l'alternative
  -- serait une empreinte d'appareil, qui compterait plus et obligerait a
  -- conserver de quoi reconnaitre quelqu'un qui n'a rien demande.
  if moi is null then
    return false;
  end if;

  insert into institution_profile_views (institution_id, viewer_id)
       values (ecole, moi)
  on conflict (institution_id, viewer_id, viewed_on) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  -- Atomique : `+ 1` et non une lecture suivie d'une ecriture. Deux
  -- telephones qui ouvrent la fiche en meme temps compteraient sinon pour un.
  update institutions
     set profile_view_count = profile_view_count + 1
   where id = ecole;

  return true;
end;
$$;

comment on function enregistrer_vue_ecole(text) is
  'Compte une vue de fiche par personne et par jour. Ne prend aucun identifiant de compte : le visiteur est auth.uid(), donc une ecole ne peut pas se fabriquer des visiteurs.';

create or replace function enregistrer_vue_prof(prof text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  if moi is null then
    return false;
  end if;

  insert into teacher_profile_views (teacher_id, viewer_id)
       values (prof, moi)
  on conflict (teacher_id, viewer_id, viewed_on) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  update teachers
     set profile_view_count = profile_view_count + 1
   where id = prof;

  return true;
end;
$$;

comment on function enregistrer_vue_prof(text) is
  'Compte une vue de fiche par personne et par jour. Un professeur voit combien on le consulte, jamais qui.';

create or replace function enregistrer_clic(promo text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  if moi is null then
    return false;
  end if;

  -- Une promotion qui n'est plus active ne se compte plus : meme regle que
  -- `enregistrer_affichage`. Sinon un ecran garde en memoire continuerait
  -- d'alimenter un chiffre deja facture.
  if not exists (
    select 1 from promotions p
     where p.id = promo and p.status = 'ACTIVE'
  ) then
    return false;
  end if;

  insert into promotion_clicks (promotion_id, viewer_id)
       values (promo, moi)
  on conflict (promotion_id, viewer_id, clicked_on) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  update promotions
     set click_count = click_count + 1, updated_at = now()
   where id = promo;

  return true;
end;
$$;

comment on function enregistrer_clic(text) is
  'Compte un clic par personne et par jour. Un clic est l''ouverture de la fiche depuis l''affiche, pas son affichage — que enregistrer_affichage compte deja.';

-- === 7. Elles restent appelables par le lecteur =========================
--
-- `revoke from public`, et **pas** de `anon` ni `authenticated`.
--
-- C'est l'inverse de ce que 0044 a fait aux autres, et la difference est
-- dans ce que la fonction accepte : celles de 0044 prennent un identifiant
-- en argument — `revenus_enseignant(text)`, `refuser_lot(text, text)` — donc
-- un navigateur pouvait leur demander les donnees de n'importe qui. Celles-ci
-- ne prennent **que la cible comptee** et lisent le visiteur dans
-- `auth.uid()` : le pire qu'un client puisse faire est de compter sa propre
-- visite, ce qui est exactement leur objet.
--
-- Le meme raisonnement que la liste `OUVERTES` de
-- `api/_lib/fonctions-fermees.test.ts` : « chacune derive son compte de
-- `auth.uid()` et ne prend aucun identifiant de compte en argument ».

revoke all on function enregistrer_vue_ecole(text) from public;
revoke all on function enregistrer_vue_prof(text) from public;
revoke all on function enregistrer_clic(text) from public;

-- `anon` aussi. Un appelant anonyme obtiendrait `auth.uid() = null` et la
-- fonction rendrait `false` sans rien ecrire : la revocation ne protege donc
-- rien de plus. Elle est la pour que la decision du 25/10 — « un visiteur
-- sans compte ne compte pas » — soit **ecrite deux fois**, dans la logique
-- et dans la permission. Le jour ou quelqu'un retire le garde-fou `if moi is
-- null`, la permission tient encore.
revoke all on function enregistrer_vue_ecole(text) from anon;
revoke all on function enregistrer_vue_prof(text) from anon;
revoke all on function enregistrer_clic(text) from anon;

grant execute on function enregistrer_vue_ecole(text) to authenticated;
grant execute on function enregistrer_vue_prof(text) to authenticated;
grant execute on function enregistrer_clic(text) to authenticated;

-- === 8. Un defaut vivant, corrige ici ===================================
--
-- `POST /promotions/:id/view` appelle `enregistrer_affichage` avec
-- `asUser(tokenOf(c))` — la cle anonyme plus le jeton du lecteur, donc le
-- role Postgres `authenticated`.
--
-- Or 0044 a revoque cette fonction de `authenticated` et ne l'a accordee
-- qu'a `service_role`. **Depuis que 0044 est posee, cette route renvoie
-- 500** : la fonction est inappelable par qui l'appelle.
--
-- Et l'accorder a `service_role` ne reparait rien : la fonction lit
-- `auth.uid()`, qui est nul sous la cle de service. Elle rendrait `false`
-- immediatement. **Elle etait devenue inutilisable par tout le monde.**
--
-- Le compteur « Affichages » est ce qu'une ecole achete. Il est reste a zero
-- sans qu'aucune epreuve ne le dise, parce qu'une epreuve qui lit du SQL ne
-- voit pas quel role appelle quelle fonction depuis TypeScript.
--
-- 0044 avait raison sur les treize autres et tort sur celle-la, pour une
-- raison qu'elle nommait elle-meme sans en tirer la consequence :
-- `enregistrer_affichage` **ne prend aucun identifiant de compte**. Elle
-- appartient a la meme famille que les trois ci-dessus.

grant execute on function enregistrer_affichage(text) to authenticated;

-- === 9. Et le meme defaut, trouve en ecrivant le precedent ==============
--
-- `POST /shop/items/:id/redeem` appelle `redeem_shop_item` avec
-- `asUser(tokenOf(c))`. 0037 l'avait revoquee de `authenticated` et accordee
-- au seul `service_role`, en la rangeant parmi les fonctions « du Worker,
-- et lui seul ».
--
-- Elle lit `auth.uid()` et rend immediatement si le compte est nul : sous la
-- cle de service elle ne fait donc rien non plus. **La boutique a points est
-- cassee depuis que 0037 est posee** — un eleve qui a gagne des points ne
-- peut pas les echanger, et l'ecran affiche « Echange impossible pour le
-- moment », ce qui se lit comme une panne passagere.
--
-- Deux fois le meme raisonnement, deux fois la meme erreur : « le Worker,
-- et lui seul » decrit **qui declenche l'appel**, pas **quel role Postgres
-- le porte**. Le Worker appelle sous le jeton du lecteur quand la fonction
-- a besoin de savoir qui lit — et c'est le cas de toutes celles qui lisent
-- `auth.uid()`.
--
-- `api/_lib/roles-appelants.test.ts` compare desormais les deux cotes, et
-- c'est la seule epreuve qui pouvait attraper ceci : les precedentes lisaient
-- soit le SQL, soit le TypeScript, jamais les deux ensemble.

grant execute on function redeem_shop_item(text) to authenticated;

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
-- Cette migration pose la place ; les routes la remplissent.
--
--   * `GET /promotions/feed` doit filtrer sur `visibility = 'PUBLIC'`, ou
--     servir une `PRIVATE` a quelqu'un qui est dans les relations de
--     l'ecole — professeur sous contrat, ou famille dont un enfant y est
--     inscrit. Sans ce filtre, la colonne ne protege rien.
--   * `POST /promotions` doit accepter la bascule, et refuser toute valeur
--     hors des deux.
--   * trois routes d'ecriture, sur le modele de `POST /promotions/:id/view` :
--     la vue d'une fiche d'ecole, la vue d'une fiche de professeur, et le
--     clic sur une affiche — chacune en `on conflict do nothing`, et chacune
--     refusant un appelant sans compte.
--   * `GET /teacher/stats` doit rendre les deux chiffres du professeur :
--     les vues de sa fiche (`teachers.profile_view_count`) et celles de ses
--     cours (la somme des `video_courses.view_count` qui lui appartiennent).
--     La somme se fait **cote serveur** : le telephone ne connait pas tous
--     ses cours, et un total calcule sur ce qu'il a en cache serait plus bas
--     que la realite — donc faux au detriment du professeur.
--   * `GET /institutions/:id/stats` doit rendre les cinq chiffres, les deux
--     « nouveaux » calcules sur **trente jours glissants** :
--       nouveaux professeurs  work_contracts, created_at >= now() - 30 jours
--       nouveaux eleves       enrolment_requests, status = 'ACCEPTED'
--                             et status_changed_at >= now() - 30 jours
--
-- Le dernier point merite une ligne : on compte les inscriptions
-- **acceptees**, pas les demandes recues. Une ecole qui lit « douze nouveaux
-- eleves » et n'en voit arriver que trois ne fait plus confiance au chiffre,
-- ni aux quatre autres.
