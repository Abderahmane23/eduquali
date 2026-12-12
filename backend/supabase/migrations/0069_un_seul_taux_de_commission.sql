-- Un seul taux de commission : 20 %, pour le direct comme pour la video.
--
-- `revenus_enseignant` comptait le direct a 60/100, en dur dans le SQL.
-- Pendant ce temps le Worker encaissait la MEME seance au taux des cours
-- video (`COURSE_COMMISSION`, applique dans `/sessions/:id/enrol`), et les
-- deux ecrans annoncaient « la plateforme retient 40 % ». Trois chiffres
-- pour un seul geste : un professeur payait une commission et en lisait
-- une autre dans ses revenus.
--
-- Le proprietaire a tranche le 08/12 : la commission reste a 20 %. Le taux
-- vit dans `shared/formules/formules.json`, que les epreuves du mobile, du
-- site et du Worker comparent a leurs constantes. Cette migration aligne le
-- dernier endroit qui lui echappait, parce qu'un `.sql` ne lit pas un JSON.
--
-- Les achats deja faits ne bougent pas : `course_purchases.commission` est
-- figee a l'achat, et la branche `videos` de cette fonction la soustrait
-- telle quelle. Seul le direct est recalcule — il n'a jamais stocke sa part,
-- il la deduit du prix du cours a chaque lecture. Un professeur verra donc
-- ses seances passees remonter de 60 a 80 % du prix. C'est voulu : le
-- montant qu'il lisait n'etait pas celui qui lui etait du.

create or replace function revenus_enseignant(prof text)
  returns table (
    direct_gnf     bigint,
    videos_gnf     bigint,
    contrats_gnf   bigint,
    retire_gnf     bigint,
    en_cours_gnf   bigint,
    places         bigint,
    achats         bigint
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with direct as (
    select
      -- 80 % : le prix moins la commission de 20 %. Entier, arrondi vers le
      -- bas comme partout ailleurs dans ce depot.
      coalesce(sum((lc.price * 80) / 100), 0)::bigint as montant,
      count(*)::bigint                                as places
    from session_enrolments se
    join live_sessions ls on ls.id = se.session_id
    join live_courses  lc on lc.id = ls.live_course_id
    where lc.teacher_id = prof
      and se.status = 'CONFIRMED'
  ),
  videos as (
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as achats
    from course_purchases cp
    join video_courses vc on vc.id = cp.course_id
    where vc.teacher_id = prof
  ),
  contrats as (
    select coalesce(sum(pay.amount), 0)::bigint as montant
    from contract_payments pay
    join work_contracts wc on wc.id = pay.contract_id
    where wc.teacher_id = prof
      and pay.status = 'PAID'
  ),
  retraits as (
    select
      coalesce(sum(amount) filter (where status = 'PAID'), 0)::bigint
        as regle,
      coalesce(sum(amount) filter (where status in ('REQUESTED', 'APPROVED')),
               0)::bigint
        as en_cours
    from payout_requests
    where teacher_id = prof
  )
  select
    direct.montant,
    videos.montant,
    contrats.montant,
    retraits.regle,
    retraits.en_cours,
    direct.places,
    videos.achats
  from direct, videos, contrats, retraits;
$$;

-- Les droits ne sont pas rejoues : `create or replace` les garde. La
-- migration 0031 avait revoque `public` et `anon` et accorde `authenticated`,
-- et 0044 a inscrit cette fonction dans la liste de celles que le Worker
-- seul appelle.
