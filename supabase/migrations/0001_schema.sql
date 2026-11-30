-- =============================================================================
-- Brendly : schéma de base (étape 1)
-- Source : IMPLEMENTATION.md §5, avec les corrections validées :
--   * slugs réservés (conflit avec les routes de l'application)
--   * clés étrangères composées (x_id, salon_id) : impossible de relier
--     des données de deux salons différents
--   * coiffeurs_services porte un salon_id
--   * triggers : création du profile à l'inscription, abonnement d'essai
--     automatique à la création d'un salon
-- =============================================================================

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- Types -----------------------------------------------------------------------
create type role_utilisateur  as enum ('super_admin', 'proprietaire', 'coiffeur', 'client');
create type statut_abonnement as enum ('essai', 'actif', 'en_retard', 'suspendu');
create type statut_rdv        as enum ('en_attente', 'confirme', 'annule', 'termine', 'absent');
create type statut_paiement   as enum ('en_attente', 'valide', 'echoue');

-- Profils (liés à auth.users) ---------------------------------------------------
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nom         text not null,
  telephone   text,
  role        role_utilisateur not null default 'client',
  created_at  timestamptz not null default now()
);

-- Salons ----------------------------------------------------------------------
create table salons (
  id              uuid primary key default gen_random_uuid(),
  proprietaire_id uuid not null references profiles(id),
  nom             text not null check (char_length(nom) between 2 and 100),
  slug            text not null unique
                  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
                  check (char_length(slug) between 3 and 60)
                  -- Doit rester synchronisé avec SLUGS_RESERVES dans lib/slug.ts
                  check (slug not in (
                    'admin', 'api', 'dashboard', 'connexion', 'inscription',
                    'deconnexion', 'auth', 'rdv', 'reserver', 'salons',
                    'aide', 'contact', 'tarifs', 'cgu', 'confidentialite',
                    'brendly', 'www', 'app', 'static', 'public'
                  )),
  description     text,
  adresse         text,
  ville           text,
  telephone       text,
  logo_url        text,
  fuseau_horaire  text not null default 'Africa/Porto-Novo',
  devise          text not null default 'XOF',
  confirmation_auto       boolean not null default true,
  delai_annulation_h      int not null default 6  check (delai_annulation_h >= 0),
  delai_min_reservation_h int not null default 2  check (delai_min_reservation_h >= 0),
  delai_max_reservation_j int not null default 60 check (delai_max_reservation_j > 0),
  actif           boolean not null default true,
  created_at      timestamptz not null default now()
);

create index on salons (proprietaire_id);

-- Abonnement (un par salon) -----------------------------------------------------
create table abonnements (
  id             uuid primary key default gen_random_uuid(),
  salon_id       uuid not null unique references salons(id) on delete cascade,
  statut         statut_abonnement not null default 'essai',
  essai_fin      timestamptz,
  periode_debut  timestamptz,
  periode_fin    timestamptz,
  created_at     timestamptz not null default now()
);

create table paiements_abonnement (
  id              uuid primary key default gen_random_uuid(),
  abonnement_id   uuid not null references abonnements(id) on delete cascade,
  montant         numeric(12,2) not null check (montant >= 0),
  devise          text not null default 'XOF',
  moyen           text,
  reference       text,
  statut          statut_paiement not null default 'en_attente',
  valide_par      uuid references profiles(id),
  created_at      timestamptz not null default now()
);

-- Équipe ----------------------------------------------------------------------
create table coiffeurs (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id) on delete cascade,
  profile_id   uuid references profiles(id) on delete set null,
  nom          text not null,
  photo_url    text,
  specialites  text[] not null default '{}',
  actif        boolean not null default true,
  unique (id, salon_id)
);

create index on coiffeurs (salon_id);
create index on coiffeurs (profile_id);

create table horaires_coiffeurs (
  id            uuid primary key default gen_random_uuid(),
  coiffeur_id   uuid not null references coiffeurs(id) on delete cascade,
  jour_semaine  smallint not null check (jour_semaine between 0 and 6), -- 0 = dimanche
  heure_debut   time not null,
  heure_fin     time not null,
  check (heure_fin > heure_debut)
);

create index on horaires_coiffeurs (coiffeur_id, jour_semaine);

create table indisponibilites (
  id           uuid primary key default gen_random_uuid(),
  coiffeur_id  uuid not null references coiffeurs(id) on delete cascade,
  debut        timestamptz not null,
  fin          timestamptz not null,
  motif        text,
  check (fin > debut)
);

create index on indisponibilites (coiffeur_id, debut);

-- Catalogue -------------------------------------------------------------------
create table services (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  categorie   text,
  nom         text not null,
  description text,
  duree_min   int not null check (duree_min > 0),
  prix        numeric(12,2) not null check (prix >= 0),
  actif       boolean not null default true,
  unique (id, salon_id)
);

create index on services (salon_id);

-- Le coiffeur et le service doivent appartenir au même salon.
create table coiffeurs_services (
  salon_id    uuid not null references salons(id) on delete cascade,
  coiffeur_id uuid not null,
  service_id  uuid not null,
  primary key (coiffeur_id, service_id),
  foreign key (coiffeur_id, salon_id) references coiffeurs(id, salon_id) on delete cascade,
  foreign key (service_id, salon_id)  references services(id, salon_id)  on delete cascade
);

create index on coiffeurs_services (salon_id);
create index on coiffeurs_services (service_id);

create table modeles (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  service_id  uuid,
  titre       text not null,
  description text,
  photos      text[] not null default '{}',
  duree_min   int check (duree_min > 0),
  prix        numeric(12,2) check (prix >= 0),
  actif       boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (id, salon_id),
  foreign key (service_id, salon_id) references services(id, salon_id)
    on delete set null (service_id)
);

create index on modeles (salon_id);

-- Clients (propres à chaque salon) ----------------------------------------------
create table clients (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  profile_id  uuid references profiles(id) on delete set null,
  nom         text not null,
  telephone   text not null,
  email       text,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (salon_id, telephone),
  unique (id, salon_id)
);

-- Rendez-vous -----------------------------------------------------------------
create table rendez_vous (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id) on delete cascade,
  client_id    uuid not null,
  coiffeur_id  uuid not null,
  service_id   uuid not null,
  modele_id    uuid,
  debut        timestamptz not null,
  fin          timestamptz not null,
  statut       statut_rdv not null default 'confirme',
  token_public uuid not null unique default gen_random_uuid(), -- lien d'annulation client
  created_at   timestamptz not null default now(),
  check (fin > debut),
  unique (id, salon_id),
  -- Toutes les références pointent vers le même salon
  foreign key (client_id, salon_id)   references clients(id, salon_id),
  foreign key (coiffeur_id, salon_id) references coiffeurs(id, salon_id),
  foreign key (service_id, salon_id)  references services(id, salon_id),
  foreign key (modele_id, salon_id)   references modeles(id, salon_id)
    on delete set null (modele_id),
  -- Interdit tout chevauchement pour un même coiffeur
  exclude using gist (
    coiffeur_id with =,
    tstzrange(debut, fin) with &&
  ) where (statut in ('en_attente', 'confirme'))
);

create index on rendez_vous (salon_id, debut);
create index on rendez_vous (coiffeur_id, debut);

-- Avis ------------------------------------------------------------------------
create table avis (
  id              uuid primary key default gen_random_uuid(),
  salon_id        uuid not null references salons(id) on delete cascade,
  rendez_vous_id  uuid not null unique,
  note            smallint not null check (note between 1 and 5),
  commentaire     text,
  signale         boolean not null default false,
  created_at      timestamptz not null default now(),
  foreign key (rendez_vous_id, salon_id) references rendez_vous(id, salon_id) on delete cascade
);

create index on avis (salon_id);

-- Journal des notifications -----------------------------------------------------
create table notifications (
  id              uuid primary key default gen_random_uuid(),
  salon_id        uuid not null references salons(id) on delete cascade,
  rendez_vous_id  uuid,
  canal           text not null check (canal in ('sms', 'email', 'whatsapp')),
  type            text not null check (type in ('confirmation', 'rappel', 'annulation', 'avis', 'nouvelle_reservation', 'echeance')),
  statut          text not null default 'en_attente' check (statut in ('en_attente', 'envoye', 'echec')),
  envoye_le       timestamptz,
  created_at      timestamptz not null default now(),
  foreign key (rendez_vous_id, salon_id) references rendez_vous(id, salon_id)
    on delete set null (rendez_vous_id)
);

create index on notifications (salon_id, created_at);

-- =============================================================================
-- Triggers
-- =============================================================================

-- Création automatique du profile à l'inscription.
-- Le rôle n'est JAMAIS lu depuis les métadonnées fournies par l'utilisateur :
-- il prend la valeur par défaut ('client') et évolue uniquement côté serveur.
create or replace function public.creer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nom, telephone)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nom'), ''),
      split_part(coalesce(new.email, ''), '@', 1),
      'Utilisateur'
    ),
    nullif(trim(new.raw_user_meta_data ->> 'telephone'), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.creer_profile();

-- À la création d'un salon :
--   * abonnement d'essai de 30 jours (1 mois gratuit)
--   * le créateur devient 'proprietaire' s'il était simple 'client'
-- TODO étape 5 : rendre la durée d'essai paramétrable par le super-admin.
create or replace function public.initialiser_salon()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.abonnements (salon_id, statut, essai_fin)
  values (new.id, 'essai', now() + interval '30 days');

  update public.profiles
     set role = 'proprietaire'
   where id = new.proprietaire_id
     and role = 'client';

  return new;
end;
$$;

create trigger on_salon_created
  after insert on salons
  for each row execute function public.initialiser_salon();
