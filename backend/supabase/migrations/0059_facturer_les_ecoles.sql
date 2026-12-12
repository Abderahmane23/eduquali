-- Facturer une ecole : 15 000 GNF par eleve, et la difference quand elle
-- en ajoute.
--
-- --- La decision du 30/10 -----------------------------------------------
--
-- Une ecole qui depasse le nombre d'eleves paye **n'est pas arretee**. On lui
-- facture la difference, au meme tarif.
--
-- C'est le bon sens du refus ici. Arreter l'ajout obligerait un directeur, en
-- pleine rentree, a choisir entre payer d'abord et inscrire sa classe — et ce
-- qu'il ferait, c'est inscrire moins d'eleves. Le produit perdrait l'usage ET
-- l'argent.
--
-- --- Ce qui est facture, et ce qui ne l'est pas -------------------------
--
-- Les eleves dont le `status` n'est pas `ENDED`, dans toutes les classes de
-- l'ecole. Un eleve retire cesse d'etre compte au mois suivant ; il n'est pas
-- rembourse sur le mois en cours, et la ligne deja emise ne bouge pas.
--
-- ⚠ **AUCUN PRORATA**, et c'est a confirmer. Un eleve ajoute le 28 du mois
-- coute le mois entier. « Au meme tarif » a ete compris comme « le meme prix
-- par eleve », pas « la fraction de mois restante » : le prorata demande de
-- decider d'une date de debut de periode par ecole, ce qui n'existe nulle
-- part aujourd'hui.
--
-- --- Pourquoi des lignes, et pas un solde -------------------------------
--
-- Un solde unique devrait etre mis a jour par chaque ajout, chaque retrait,
-- chaque paiement — et le jour ou l'un des trois chemins oublie, c'est le
-- solde qu'on croit plutot que les mouvements.
--
-- Chaque ligne dit : telle periode, tant d'eleves en plus, tant de francs.
-- Le du est leur somme, et il se recalcule toujours a partir des faits. C'est
-- la meme regle que pour les revenus d'un professeur, et pour la meme raison.

create table if not exists institution_invoices (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,

  -- « 2026-10 ». Le mois, pas une date : la facturation est mensuelle, et
  -- comparer des mois est ce qu'on fait tout le temps ici.
  periode         text not null check (periode ~ '^[0-9]{4}-[0-9]{2}$'),

  -- Le NOMBRE d'eleves que cette ligne facture, pas le total de l'ecole.
  -- Une ligne d'ajustement en porte la difference.
  eleves          integer not null check (eleves > 0),

  -- Recopie a l'emission, et c'est voulu : le tarif peut changer, une
  -- facture emise ne change pas. Sans cette colonne, relire une facture de
  -- l'an dernier la recalculerait au prix d'aujourd'hui.
  prix_unitaire   integer not null check (prix_unitaire >= 0),
  montant_gnf     integer not null check (montant_gnf >= 0),

  motif           text not null check (motif in ('INITIAL', 'AJUSTEMENT')),
  created_at      timestamptz not null default now()
);

comment on table institution_invoices is
  'Les lignes de facturation d''une ecole. Le du est leur somme — jamais un '
  'solde stocke, qui divergerait au premier chemin qui oublie de l''ecrire.';

comment on column institution_invoices.prix_unitaire is
  'Le tarif AU MOMENT DE L''EMISSION. Une facture emise ne se recalcule pas '
  'au prix d''aujourd''hui.';

create index if not exists institution_invoices_ecole_idx
  on institution_invoices (institution_id, periode);

/*
 * Mettre la facturation a jour pour une periode.
 *
 * --- Rejouable, et c'est ce qui la rend sure --------------------------
 *
 * Elle compare le nombre d'eleves ACTUEL a ce qui a **deja** ete facture
 * pour cette periode, et n'emet que la difference. L'appeler dix fois de
 * suite n'emet qu'une ligne ; l'appeler apres chaque import emet exactement
 * ce qui manque.
 *
 * C'est ce qui permet de la brancher a la fois sur l'ajout d'eleves et sur
 * le cron mensuel sans tenir de curseur, et sans craindre qu'une execution
 * manquee double la suivante.
 *
 * Rend la ligne emise, ou `null` quand il n'y avait rien a facturer.
 */
create or replace function facturer_ecole(
  p_institution text,
  p_periode     text default to_char(now(), 'YYYY-MM'),
  p_prix        integer default 15000
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actuels   integer;
  v_factures  integer;
  v_diff      integer;
  v_motif     text;
  v_ligne     text;
begin
  if p_institution is null then
    raise exception 'ecole requise' using errcode = '22023';
  end if;

  -- Les eleves de toutes les classes de l'ecole, les retires exclus.
  select count(*) into v_actuels
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  select coalesce(sum(eleves), 0) into v_factures
    from institution_invoices
   where institution_id = p_institution
     and periode = p_periode;

  v_diff := v_actuels - v_factures;

  /*
   * Rien a faire quand le compte a baisse.
   *
   * Un eleve retire en cours de mois ne genere pas de ligne negative : la
   * periode en cours est due, et le mois suivant partira du nouveau compte
   * puisque `v_factures` y vaudra zero.
   */
  if v_diff <= 0 then
    return null;
  end if;

  v_motif := case when v_factures = 0 then 'INITIAL' else 'AJUSTEMENT' end;

  insert into institution_invoices
    (institution_id, periode, eleves, prix_unitaire, montant_gnf, motif)
  values
    (p_institution, p_periode, v_diff, p_prix, v_diff * p_prix, v_motif)
  returning id into v_ligne;

  return jsonb_build_object(
    'ligneId', v_ligne,
    'periode', p_periode,
    'eleves', v_diff,
    'montantGnf', v_diff * p_prix,
    'motif', v_motif,
    'totalEleves', v_actuels
  );
end;
$$;

comment on function facturer_ecole(text, text, integer) is
  'Emet la difference entre les eleves actuels et ceux deja factures pour la '
  'periode. Rejouable : dix appels n''emettent qu''une ligne.';

revoke all on function facturer_ecole(text, text, integer) from public;
revoke all on function facturer_ecole(text, text, integer) from anon;
revoke all on function facturer_ecole(text, text, integer) from authenticated;

-- =========================================================================
-- Qui lit ses factures
-- =========================================================================
--
-- L'ecole les siennes, en lecture seule. Aucune politique d'ecriture : une
-- facture s'emet par `facturer_ecole`, sous la cle de service. Laisser une
-- ecole ecrire dans cette table reviendrait a la laisser se facturer
-- elle-meme.
alter table institution_invoices enable row level security;

drop policy if exists factures_ecole_lecture on institution_invoices;
create policy factures_ecole_lecture on institution_invoices
  for select
  using (institution_id = my_institution_id());
