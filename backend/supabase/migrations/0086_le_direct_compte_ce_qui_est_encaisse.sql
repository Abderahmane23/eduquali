-- La part du professeur sur un direct : ce qui a ete encaisse (16/12).
--
-- Decision prise pour le proprietaire (« carte blanche ») : la branche
-- `direct` de `revenus_enseignant` lit desormais `course_purchases` (les
-- places payees, `enrolment_id` renseigne), comme la branche `videos` depuis
-- 0084. Le montant et la commission sont ceux de l'achat : ni un changement de
-- prix, ni une place confirmee sans paiement ne modifient ce qui est du.
--
-- Le reste de la fonction est celui de 0084.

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
    -- Ce qui a ete ENCAISSE pour une place (16/12) : le montant paye moins
    -- la commission, tous deux figes a l'achat. On comptait le prix ACTUEL du
    -- cours pour toute place confirmee, payee ou non : changer le prix
    -- changeait le passe, et une place confirmee sans paiement comptait
    -- comme gagnee.
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as places
    from course_purchases cp
    join session_enrolments se on se.id = cp.enrolment_id
    join live_sessions      ls on ls.id = se.session_id
    join live_courses       lc on lc.id = ls.live_course_id
    where lc.teacher_id = prof
      and cp.status = 'PAID'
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
