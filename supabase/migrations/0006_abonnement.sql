-- =============================================================================
-- Brendly : étape 5, abonnement et super-admin
--   * paramètres de la plateforme (prix 15 000 FCFA, essai 30 j, grâce 5 j)
--   * déclaration de paiement par le propriétaire, validation par le super-admin
--   * lecture seule imposée par la base pour un salon suspendu (F9.6)
--   * notifications sans rendez-vous (rappel d'échéance) sans doublon
-- =============================================================================

-- Paramètres (une seule ligne) ------------------------------------------------------
create table parametres_plateforme (
  id                    boolean primary key default true check (id),
  prix_mensuel          numeric(12,2) not null default 15000 check (prix_mensuel >= 0),
  devise                text not null default 'XOF',
  essai_jours           int not null default 30 check (essai_jours between 0 and 365),
  grace_jours           int not null default 5 check (grace_jours between 0 and 60),
  instructions_paiement text check (char_length(instructions_paiement) <= 1000),
  modifie_le            timestamptz not null default now()
);
insert into parametres_plateforme default values;

alter table parametres_plateforme enable row level security;
-- Prix et instructions de paiement : publics (page « Mon abonnement », future page tarifs).
create policy parametres_lecture on parametres_plateforme for select using (true);
create policy parametres_admin on parametres_plateforme
  for update using (public.est_super_admin()) with check (public.est_super_admin());

-- Durée d'essai paramétrable (F9.1) : le trigger de création de salon la lit ici.
create or replace function public.initialiser_salon()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jours int;
begin
  select essai_jours into v_jours from public.parametres_plateforme where id;
  insert into public.abonnements (salon_id, statut, essai_fin)
  values (new.id, 'essai', now() + make_interval(days => coalesce(v_jours, 30)));

  update public.profiles
     set role = 'proprietaire'
   where id = new.proprietaire_id
     and role = 'client';

  return new;
end;
$$;

-- Paiements --------------------------------------------------------------------------
alter table paiements_abonnement
  add column declare_par   uuid references profiles(id),
  add column valide_le     timestamptz,
  add column motif_refus   text check (char_length(motif_refus) <= 500),
  add column periode_debut timestamptz,
  add column periode_fin   timestamptz,
  add constraint paiements_moyen_check check (moyen in ('mtn_momo', 'moov_money', 'celtiis_cash', 'especes', 'virement', 'autre')),
  add constraint paiements_reference_longueur check (char_length(reference) <= 100);

-- Une même référence de transaction ne peut pas servir deux fois (hors paiements refusés).
create unique index paiements_reference_unique
  on paiements_abonnement (lower(reference))
  where reference is not null and statut <> 'echoue';

create index on paiements_abonnement (statut, created_at);
create index on paiements_abonnement (abonnement_id, created_at);

-- Le propriétaire DÉCLARE un paiement : toujours « en attente », jamais validé par lui.
create policy paiements_declaration on paiements_abonnement
  for insert with check (
    statut = 'en_attente'
    and declare_par = auth.uid()
    and valide_par is null and valide_le is null
    and periode_debut is null and periode_fin is null
    and exists (
      select 1 from public.abonnements a
      where a.id = abonnement_id and public.est_proprietaire_salon(a.salon_id)
    )
  );

-- Validation atomique (paiement + abonnement). Réservée au serveur (service_role) :
-- la période est calculée par lib/abonnement.ts, testée unitairement.
create or replace function public.valider_paiement(
  p_paiement_id uuid,
  p_debut timestamptz,
  p_fin timestamptz,
  p_valide_par uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_abonnement uuid;
begin
  update public.paiements_abonnement
     set statut = 'valide', valide_par = p_valide_par, valide_le = now(),
         periode_debut = p_debut, periode_fin = p_fin
   where id = p_paiement_id and statut = 'en_attente'
  returning abonnement_id into v_abonnement;

  if v_abonnement is null then
    raise exception 'Paiement introuvable ou déjà traité' using errcode = 'P0002';
  end if;

  update public.abonnements
     set statut = 'actif', periode_debut = p_debut, periode_fin = p_fin
   where id = v_abonnement;
  return v_abonnement;
end;
$$;

revoke execute on function public.valider_paiement(uuid, timestamptz, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.valider_paiement(uuid, timestamptz, timestamptz, uuid) to service_role;

-- Notifications sans rendez-vous (échéance) : une seule fois par clé -------------------
alter table notifications add column cle text;
create unique index notifications_cle_unique on notifications (salon_id, type, cle) where cle is not null;

-- =============================================================================
-- Lecture seule d'un salon suspendu (F9.6)
-- Policies RESTRICTIVES : elles s'ajoutent (ET logique) aux policies existantes,
-- uniquement pour insert / update / delete. La lecture reste intacte (R5), la
-- déclaration de paiement aussi. Le serveur (service_role) n'est pas concerné :
-- les réservations publiques sont déjà refusées par lib/reservation.ts.
-- =============================================================================

create or replace function public.salon_modifiable(s uuid) returns boolean
language sql security definer stable
set search_path = ''
as $$
  select public.est_super_admin()
      or not exists (select 1 from public.abonnements where salon_id = s and statut = 'suspendu');
$$;

do $$
declare
  t text;
  cible text;
begin
  foreach t in array array[
    'services', 'modeles', 'coiffeurs', 'coiffeurs_services', 'horaires_salon',
    'fermetures_salon', 'clients', 'rendez_vous', 'avis',
    'horaires_coiffeurs', 'indisponibilites', 'salons'
  ] loop
    cible := case
      when t in ('horaires_coiffeurs', 'indisponibilites') then 'public.salon_du_coiffeur(coiffeur_id)'
      when t = 'salons' then 'id'
      else 'salon_id'
    end;
    if t <> 'salons' then
      execute format(
        'create policy %I on %I as restrictive for insert to authenticated with check (public.salon_modifiable(%s))',
        t || '_lecture_seule_ajout', t, cible);
      execute format(
        'create policy %I on %I as restrictive for delete to authenticated using (public.salon_modifiable(%s))',
        t || '_lecture_seule_suppression', t, cible);
    end if;
    execute format(
      'create policy %I on %I as restrictive for update to authenticated using (public.salon_modifiable(%s))',
      t || '_lecture_seule_modification', t, cible);
  end loop;
end;
$$;

-- Remplacement des horaires : sous lecture seule, la suppression serait filtrée en
-- silence (0 ligne) et une liste vide « réussirait » sans rien faire. Refus explicite.
create or replace function public.remplacer_horaires_coiffeur(p_coiffeur_id uuid, p_plages jsonb)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if not public.est_proprietaire_salon(public.salon_du_coiffeur(p_coiffeur_id)) then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if not public.salon_modifiable(public.salon_du_coiffeur(p_coiffeur_id)) then
    raise exception 'salon_suspendu' using errcode = '42501';
  end if;

  delete from public.horaires_coiffeurs where coiffeur_id = p_coiffeur_id;

  insert into public.horaires_coiffeurs (coiffeur_id, jour_semaine, heure_debut, heure_fin)
  select p_coiffeur_id, (p ->> 'jour')::smallint, (p ->> 'debut')::time, (p ->> 'fin')::time
  from jsonb_array_elements(coalesce(p_plages, '[]'::jsonb)) as p;
end;
$$;

create or replace function public.remplacer_horaires_salon(p_salon_id uuid, p_plages jsonb)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if not public.est_proprietaire_salon(p_salon_id) then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if not public.salon_modifiable(p_salon_id) then
    raise exception 'salon_suspendu' using errcode = '42501';
  end if;

  delete from public.horaires_salon where salon_id = p_salon_id;

  insert into public.horaires_salon (salon_id, jour_semaine, heure_debut, heure_fin)
  select p_salon_id, (p ->> 'jour')::smallint, (p ->> 'debut')::time, (p ->> 'fin')::time
  from jsonb_array_elements(coalesce(p_plages, '[]'::jsonb)) as p;
end;
$$;

-- Photos du salon suspendu : plus d'ajout, de remplacement ni de suppression.
create policy photos_lecture_seule_ajout on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'salons' or public.salon_modifiable(public.salon_du_fichier(name)));
create policy photos_lecture_seule_modification on storage.objects
  as restrictive for update to authenticated
  using (bucket_id <> 'salons' or public.salon_modifiable(public.salon_du_fichier(name)));
create policy photos_lecture_seule_suppression on storage.objects
  as restrictive for delete to authenticated
  using (bucket_id <> 'salons' or public.salon_modifiable(public.salon_du_fichier(name)));
