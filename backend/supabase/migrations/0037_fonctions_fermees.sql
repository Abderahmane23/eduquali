-- Les fonctions qui passent outre RLS se ferment au navigateur (18/10).
--
-- --- Ce qui a déclenché cette migration ----------------------------------
--
-- La migration 0034 crée `usage_compte(qui, quoi, depuis)` et l'accorde à
-- `service_role` :
--
--     grant execute on function usage_compte to service_role;
--
-- Un `grant` n'enlève rien. En Postgres, une fonction nouvellement créée est
-- exécutable par `PUBLIC` : accorder à `service_role` ajoute un droit, il ne
-- retire pas celui que tout le monde avait déjà.
--
-- Vérifié sur la base en ligne, avec la seule clé publique — celle que tout
-- visiteur reçoit dans le bundle du site :
--
--     POST /rest/v1/rpc/usage_compte        →  200, "0"
--     POST /rest/v1/rpc/ai_messages_du_jour →  200, "0"
--
-- Les deux sont `security definer` : elles lisent en passant outre RLS. Or
-- toutes deux prennent le compte en **argument**. N'importe qui pouvait donc
-- demander « combien de directs a suivis le compte X » ou « combien de
-- questions a posées le compte Y aujourd'hui », pour n'importe quel
-- identifiant.
--
-- Ce ne sont pas les fuites les plus graves : il faut déjà tenir un UUID, et
-- la réponse est un nombre. Mais ce sont des habitudes de consommation, elles
-- concernent des enfants, et rien n'obligeait à les ouvrir.
--
-- --- Pourquoi les cinq autres suivent ------------------------------------
--
-- Un inventaire des fonctions `security definer` du dépôt en a montré sept
-- dans ce cas. Pour chacune, une seule question : **qui l'appelle ?**
--
--     crediter_points      aucun appelant (déclenchée par trigger)
--     offrir_points        aucun appelant
--     purge_audit_events   aucun appelant
--     draw_raffle          aucun appelant
--     redeem_shop_item     le Worker, et lui seul
--     ai_messages_du_jour  le Worker, et lui seul
--     usage_compte         le Worker, et lui seul
--
-- Aucune n'est appelée depuis un navigateur ni depuis l'APK. Les laisser
-- ouvertes n'ouvre donc rien d'utile, et ferme mal deux choses sérieuses :
-- `crediter_points(beneficiaire, montant, …)` **crédite des points à un
-- compte arbitraire** — de quoi s'en accorder puis les dépenser à la
-- boutique — et `purge_audit_events(retention_months)` **supprime des lignes
-- d'audit**, c'est-à-dire la trace de ce qui s'est passé.
--
-- Je n'ai pas sondé ces deux-là sur la base en ligne : une sonde qui crédite
-- des points ou détruit une preuve n'est pas une sonde. Elles sont fermées
-- par précaution, ce qui ne coûte rien puisque personne ne les appelle.
--
-- --- Ce qui n'est PAS touché ---------------------------------------------
--
-- Les aides de RLS — `my_teacher_id`, `my_parent_id`, `my_institution_id`,
-- `current_role_is`, `has_bought_course`, `course_of_item`,
-- `est_membre_groupe`, `compte_actif` — restent ouvertes, et **doivent** le
-- rester : elles sont évaluées à l'intérieur des politiques, par le rôle qui
-- interroge. Les révoquer fermerait la base à tout le monde.
--
-- Elles sont d'ailleurs sans danger : elles dérivent de `auth.uid()` et ne
-- prennent aucun identifiant en argument. On ne peut pas leur demander le
-- compte de quelqu'un d'autre.
--
-- --- La règle, pour la prochaine fois ------------------------------------
--
-- **Une fonction `security definer` se révoque d'abord, et s'accorde
-- ensuite.** `remplacer_competences` (migration 0029) le faisait déjà ; j'ai
-- écrit 0034 sans suivre ce précédent.

-- --- Pourquoi une boucle, et non sept blocs de `revoke` --------------------
--
-- Premier passage, le 22/10 : la migration s'est arrêtée sur
--
--     ERROR: 42883: function crediter_points(uuid, integer, text, text)
--     does not exist
--
-- `crediter_points` est créée par la migration 0023, qui n'est pas posée sur
-- cette base. Un `revoke` sur une fonction absente est une **erreur**, pas un
-- avertissement : il interrompt le fichier entier. Les deux fermetures qui
-- comptent vraiment — `usage_compte` et `ai_messages_du_jour`, dont
-- l'ouverture a été constatée depuis le navigateur — se trouvaient en tête et
-- n'ont donc jamais été appliquées. Une migration qui échoue à mi-course
-- laisse exactement ce qu'elle venait fermer.
--
-- La liste reste **explicite**, et c'est essentiel : les aides de RLS citées
-- plus haut doivent rester ouvertes, donc on ne peut pas boucler sur toutes
-- les fonctions `security definer`. On boucle sur ces sept-là, et seulement
-- elles.
--
-- `to_regprocedure` rend `NULL` pour une signature inconnue au lieu de lever.
-- Une fonction absente est signalée et passée : le jour où 0023 sera posée,
-- `crediter_points` naîtra ouverte à PUBLIC — c'est le défaut même que cette
-- migration corrige — et il faudra rejouer ce fichier. Il est écrit pour
-- pouvoir l'être autant de fois qu'il le faut.

do $$
declare
  cible text;
  trouvee oid;
  absentes text[] := '{}';
  signatures text[] := array[
    -- Les deux dont l'ouverture est constatée depuis le navigateur.
    'usage_compte(uuid, text, timestamptz)',
    'ai_messages_du_jour(uuid)',
    -- Les cinq fermées par précaution : aucune n'est appelée depuis un
    -- client.
    'crediter_points(uuid, integer, text, text)',
    'offrir_points(uuid, integer)',
    'purge_audit_events(integer)',
    'draw_raffle(text)',
    'redeem_shop_item(text)'
  ];
begin
  foreach cible in array signatures loop
    trouvee := to_regprocedure(cible);

    if trouvee is null then
      absentes := absentes || cible;
      continue;
    end if;

    -- `revoke` d'abord, `grant` ensuite : c'est la règle que 0034 n'avait
    -- pas suivie, et toute la raison de ce fichier.
    execute format('revoke all on function %s from public', cible);
    execute format('revoke all on function %s from anon', cible);
    execute format('revoke all on function %s from authenticated', cible);
    execute format('grant execute on function %s to service_role', cible);
  end loop;

  if array_length(absentes, 1) is not null then
    raise notice 'Fonctions absentes de cette base, non fermees : %. Elles naitront ouvertes a PUBLIC le jour ou leur migration sera posee : rejouez ce fichier apres.', array_to_string(absentes, ', ');
  end if;
end $$;

-- Le commentaire ne porte que sur une fonction dont la présence est établie :
-- `usage_compte` vient de 0034, et c'est sa réponse à la clé publique qui a
-- déclenché cette migration.
do $$
begin
  if to_regprocedure('usage_compte(uuid, text, timestamptz)') is not null then
    execute $c$comment on function usage_compte is 'Le nombre de gestes consommes depuis une date. Reservee a la cle de service : qui est un simple argument, et la fonction passe outre RLS.'$c$;
  end if;
end $$;
