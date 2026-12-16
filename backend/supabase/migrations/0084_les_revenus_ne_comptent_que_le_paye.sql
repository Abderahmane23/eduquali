-- Les revenus d'un professeur ne comptent que les achats payes (16/12).
--
-- La branche `videos` de `revenus_enseignant` additionnait toutes les lignes
-- de `course_purchases`, quel que soit leur statut. Or `/purchases` cree la
-- ligne en PENDING des que l'eleve lance le paiement : un achat abandonne
-- apparaissait comme « disponible », et `/teacher/payouts` acceptait un
-- retrait sur cette somme. Trouve par la relecture du parcours professeur.
--
-- Seul ce filtre change ; le reste de la fonction est celui de 0069.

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
      -- Paye seulement. `/purchases` cree la ligne en PENDING avant que
      -- l'eleve valide sur son telephone : un achat abandonne comptait
      -- comme gagne, et un retrait pouvait etre demande dessus.
      and cp.status = 'PAID'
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
