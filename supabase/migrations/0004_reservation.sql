-- =============================================================================
-- Brendly : étape 3, réservation et agenda
--   * consentement SMS des clients (exigence de confidentialité, cahier §6)
--   * origine d'un rendez-vous (en ligne / saisi par le salon)
--   * journal anti-spam des réservations publiques
--   * droits des coiffeurs resserrés sur clients et rendez-vous
-- =============================================================================

alter table clients
  add column consentement_sms    boolean not null default false,
  add column consentement_sms_le timestamptz;

alter table rendez_vous
  add column origine text not null default 'en_ligne' check (origine in ('en_ligne', 'salon'));

-- Anti-spam ---------------------------------------------------------------------
-- Écrit et lu uniquement par le serveur (service_role) : RLS activée, aucune policy.
-- L'adresse IP n'est jamais stockée en clair (empreinte SHA-256 salée).
create table tentatives_reservation (
  id          bigint generated always as identity primary key,
  salon_id    uuid not null references salons(id) on delete cascade,
  ip_hash     text not null,
  telephone   text,
  created_at  timestamptz not null default now()
);

create index on tentatives_reservation (ip_hash, created_at);
create index on tentatives_reservation (created_at);

alter table tentatives_reservation enable row level security;

-- =============================================================================
-- Droits des coiffeurs (cahier §3 : « consulter son planning et ses rendez-vous »)
--   propriétaire : tous les droits sur les clients et rendez-vous de son salon
--   coiffeur     : lit SES rendez-vous et les clients concernés ;
--                  ne peut changer que le statut de ses rendez-vous (terminé / absent)
-- =============================================================================

drop policy clients_acces on clients;
drop policy rdv_acces on rendez_vous;

create or replace function public.client_suivi_par_moi(c uuid) returns boolean
language sql security definer stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.rendez_vous r
    join public.coiffeurs co on co.id = r.coiffeur_id
    where r.client_id = c and co.profile_id = auth.uid()
  );
$$;

create policy clients_proprietaire on clients
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));
create policy clients_lecture_coiffeur on clients
  for select using (public.client_suivi_par_moi(id));

create policy rdv_proprietaire on rendez_vous
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));
create policy rdv_lecture_coiffeur on rendez_vous
  for select using (public.est_ce_coiffeur(coiffeur_id));
create policy rdv_statut_coiffeur on rendez_vous
  for update using (public.est_ce_coiffeur(coiffeur_id))
  with check (public.est_ce_coiffeur(coiffeur_id));

-- La policy de mise à jour ne peut pas limiter les colonnes : un trigger s'en charge.
-- Ne s'applique qu'aux requêtes d'utilisateurs connectés (pas au serveur ni aux fonctions internes).
create or replace function public.verifier_modif_rdv_coiffeur()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and not public.est_proprietaire_salon(old.salon_id) then
    if (new.salon_id, new.client_id, new.coiffeur_id, new.service_id, new.modele_id,
        new.debut, new.fin, new.token_public, new.origine)
       is distinct from
       (old.salon_id, old.client_id, old.coiffeur_id, old.service_id, old.modele_id,
        old.debut, old.fin, old.token_public, old.origine) then
      raise exception 'Un coiffeur ne peut modifier que le statut' using errcode = '42501';
    end if;
    if new.statut not in ('termine', 'absent') then
      raise exception 'Statut non autorisé pour un coiffeur' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger rdv_modif_coiffeur
  before update on rendez_vous
  for each row execute function public.verifier_modif_rdv_coiffeur();
