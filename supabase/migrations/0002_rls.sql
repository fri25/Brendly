-- =============================================================================
-- Brendly : sécurité et isolation (Row Level Security)
-- Source : IMPLEMENTATION.md §6, complété pour horaires_coiffeurs,
-- indisponibilites, coiffeurs_services, notifications et profiles.
--
-- Principe : lecture = a_acces_salon (propriétaire + équipe + super-admin),
--            écriture = est_proprietaire_salon (propriétaire + super-admin).
-- Les écritures « système » (réservations publiques, avis, notifications,
-- paiements) passent par le serveur avec la clé service_role, qui contourne la RLS.
-- =============================================================================

-- Fonctions utilitaires ---------------------------------------------------------
-- security definer : lisent les tables sans déclencher la RLS (évite la récursion).
-- search_path figé : empêche le détournement par un objet homonyme.

create or replace function public.est_super_admin() returns boolean
language sql security definer stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin'
  );
$$;

create or replace function public.a_acces_salon(s uuid) returns boolean
language sql security definer stable
set search_path = ''
as $$
  select
    public.est_super_admin()
    or exists (select 1 from public.salons    where id = s and proprietaire_id = auth.uid())
    or exists (select 1 from public.coiffeurs where salon_id = s and profile_id = auth.uid());
$$;

create or replace function public.est_proprietaire_salon(s uuid) returns boolean
language sql security definer stable
set search_path = ''
as $$
  select public.est_super_admin()
      or exists (select 1 from public.salons where id = s and proprietaire_id = auth.uid());
$$;

-- Salon d'un coiffeur (pour les tables sans salon_id).
create or replace function public.salon_du_coiffeur(c uuid) returns uuid
language sql security definer stable
set search_path = ''
as $$
  select salon_id from public.coiffeurs where id = c;
$$;

-- Vrai si l'utilisateur connecté est ce coiffeur.
create or replace function public.est_ce_coiffeur(c uuid) returns boolean
language sql security definer stable
set search_path = ''
as $$
  select exists (
    select 1 from public.coiffeurs where id = c and profile_id = auth.uid()
  );
$$;

-- Activer la RLS partout ----------------------------------------------------------
alter table profiles             enable row level security;
alter table salons               enable row level security;
alter table abonnements          enable row level security;
alter table paiements_abonnement enable row level security;
alter table coiffeurs            enable row level security;
alter table horaires_coiffeurs   enable row level security;
alter table indisponibilites     enable row level security;
alter table services             enable row level security;
alter table coiffeurs_services   enable row level security;
alter table modeles              enable row level security;
alter table clients              enable row level security;
alter table rendez_vous          enable row level security;
alter table avis                 enable row level security;
alter table notifications        enable row level security;

-- Profils -----------------------------------------------------------------------
-- Chacun ne lit et ne modifie que son propre profil.
-- Le rôle est verrouillé par les droits de colonne : seuls nom et telephone
-- sont modifiables par un utilisateur. Création par trigger uniquement.
create policy profiles_lecture on profiles
  for select using (id = auth.uid() or public.est_super_admin());
create policy profiles_modification on profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

revoke insert, update, delete on profiles from anon, authenticated;
grant update (nom, telephone) on profiles to authenticated;

-- Salons ------------------------------------------------------------------------
-- Lecture publique des salons actifs (page /{slug}), écriture par le propriétaire.
-- Pas de suppression : aucune donnée n'est supprimée (cf. F9.6).
create policy salons_lecture_publique on salons
  for select using (actif = true or public.a_acces_salon(id));
create policy salons_creation on salons
  for insert with check (proprietaire_id = auth.uid());
create policy salons_modification on salons
  for update using (public.est_proprietaire_salon(id))
  with check (proprietaire_id = auth.uid() or public.est_super_admin());

-- Services : lecture publique (vitrine), écriture par le propriétaire ------------
create policy services_lecture on services
  for select using (actif = true or public.a_acces_salon(salon_id));
create policy services_ecriture on services
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- Modèles : même logique ---------------------------------------------------------
create policy modeles_lecture on modeles
  for select using (actif = true or public.a_acces_salon(salon_id));
create policy modeles_ecriture on modeles
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- Coiffeurs : lecture publique, écriture par le propriétaire ----------------------
create policy coiffeurs_lecture on coiffeurs
  for select using (actif = true or public.a_acces_salon(salon_id));
create policy coiffeurs_ecriture on coiffeurs
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- Coiffeurs ↔ services : équipe en lecture, propriétaire en écriture ---------------
-- (le calcul des créneaux publics se fait côté serveur)
create policy coiffeurs_services_lecture on coiffeurs_services
  for select using (public.a_acces_salon(salon_id));
create policy coiffeurs_services_ecriture on coiffeurs_services
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- Horaires des coiffeurs ----------------------------------------------------------
create policy horaires_lecture on horaires_coiffeurs
  for select using (public.a_acces_salon(public.salon_du_coiffeur(coiffeur_id)));
create policy horaires_ecriture on horaires_coiffeurs
  for all using (public.est_proprietaire_salon(public.salon_du_coiffeur(coiffeur_id)))
  with check (public.est_proprietaire_salon(public.salon_du_coiffeur(coiffeur_id)));

-- Indisponibilités : jamais publiques (le motif est privé) ------------------------
-- Le propriétaire gère toute son équipe ; un coiffeur gère les siennes (cahier §3).
create policy indispos_lecture on indisponibilites
  for select using (public.a_acces_salon(public.salon_du_coiffeur(coiffeur_id)));
create policy indispos_ecriture on indisponibilites
  for all using (
    public.est_proprietaire_salon(public.salon_du_coiffeur(coiffeur_id))
    or public.est_ce_coiffeur(coiffeur_id)
  )
  with check (
    public.est_proprietaire_salon(public.salon_du_coiffeur(coiffeur_id))
    or public.est_ce_coiffeur(coiffeur_id)
  );

-- Clients et rendez-vous : jamais publics, accès équipe du salon uniquement --------
-- TODO étape 3 : restreindre l'écriture des coiffeurs (cf. point 10 du plan).
create policy clients_acces on clients
  for all using (public.a_acces_salon(salon_id))
  with check (public.a_acces_salon(salon_id));
create policy rdv_acces on rendez_vous
  for all using (public.a_acces_salon(salon_id))
  with check (public.a_acces_salon(salon_id));

-- Avis : lecture publique (hors signalés), écriture via le serveur ----------------
create policy avis_lecture on avis
  for select using (signale = false or public.a_acces_salon(salon_id));

-- Notifications : journal en lecture pour le propriétaire, écrit par le serveur ---
create policy notifications_lecture on notifications
  for select using (public.est_proprietaire_salon(salon_id));

-- Abonnements : visibles par le propriétaire, gérés par le super-admin ------------
create policy abo_lecture on abonnements
  for select using (public.est_proprietaire_salon(salon_id));
create policy abo_admin on abonnements
  for all using (public.est_super_admin()) with check (public.est_super_admin());

create policy paiements_lecture on paiements_abonnement
  for select using (
    public.est_super_admin() or exists (
      select 1 from abonnements a
      where a.id = abonnement_id and public.est_proprietaire_salon(a.salon_id)
    )
  );
create policy paiements_admin on paiements_abonnement
  for all using (public.est_super_admin()) with check (public.est_super_admin());
