# Guide d'implémentation : Brendly, plateforme SaaS de salons de coiffure

Ce document sert de point de départ technique. Il complète `cahier-des-charges.md`. Il peut être placé à la racine du dépôt (ou renommé `CLAUDE.md` si vous développez avec Claude Code) pour donner le contexte à chaque session.

---

## 1. Résumé du projet

**Brendly** est une plateforme **multi-salons (multi-tenant)** vendue en **abonnement mensuel**. Chaque salon dispose de : services, équipe, catalogue de modèles, agenda, réservation en ligne, notifications SMS, avis. Un super-admin gère les salons et les abonnements.

**Principe central** : une seule application, une seule base de données. Chaque donnée métier porte un `salon_id`, et l'isolation est imposée par PostgreSQL (Row Level Security).

---

## 2. Stack

| Couche | Technologie |
|---|---|
| Front | Next.js (App Router) + TypeScript + Tailwind CSS |
| Base de données / Auth / Storage | Supabase (PostgreSQL) |
| Validation | Zod |
| Dates | date-fns + date-fns-tz |
| SMS | Fournisseur à choisir (abstraction `sendSms()`) |
| Paiement abonnement | Manuel au départ, webhook Mobile Money ensuite |
| Tâches planifiées | Supabase Cron (`pg_cron`) ou route API appelée par un cron |
| Tests | Vitest (logique) + Playwright (parcours de réservation) |

---

## 3. Structure du projet

```
/
├── app/
│   ├── (public)/
│   │   └── [slug]/                 # page publique d'un salon
│   │       ├── page.tsx            # vitrine + catalogue
│   │       ├── reserver/page.tsx   # parcours de réservation
│   │       └── rdv/[token]/page.tsx# annulation/modification par lien
│   ├── (auth)/connexion, inscription
│   ├── dashboard/                  # espace propriétaire / coiffeur
│   │   ├── agenda/
│   │   ├── services/
│   │   ├── equipe/
│   │   ├── modeles/
│   │   ├── avis/
│   │   └── abonnement/
│   ├── admin/                      # espace super-admin
│   └── api/
│       ├── creneaux/route.ts       # calcul des créneaux libres
│       ├── reservations/route.ts   # création sécurisée d'un rendez-vous
│       ├── cron/rappels/route.ts
│       └── cron/abonnements/route.ts
├── lib/
│   ├── supabase/ (client.ts, server.ts, admin.ts)
│   ├── creneaux.ts                 # algorithme de disponibilité
│   ├── sms.ts
│   └── abonnement.ts
├── supabase/
│   └── migrations/
│       ├── 0001_schema.sql
│       └── 0002_rls.sql
└── tests/
```

---

## 4. Variables d'environnement

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # serveur uniquement, jamais exposée au navigateur
SMS_API_KEY=
SMS_SENDER_ID=
CRON_SECRET=                      # protège les routes /api/cron/*
NEXT_PUBLIC_APP_URL=
```

---

## 5. Schéma de base de données (`0001_schema.sql`)

```sql
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- Types
create type role_utilisateur   as enum ('super_admin', 'proprietaire', 'coiffeur', 'client');
create type statut_abonnement  as enum ('essai', 'actif', 'en_retard', 'suspendu');
create type statut_rdv         as enum ('en_attente', 'confirme', 'annule', 'termine', 'absent');
create type statut_paiement    as enum ('en_attente', 'valide', 'echoue');

-- Profils (liés à auth.users de Supabase)
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nom         text not null,
  telephone   text,
  role        role_utilisateur not null default 'client',
  created_at  timestamptz not null default now()
);

-- Salons
create table salons (
  id              uuid primary key default gen_random_uuid(),
  proprietaire_id uuid not null references profiles(id),
  nom             text not null,
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  description     text,
  adresse         text,
  ville           text,
  telephone       text,
  logo_url        text,
  fuseau_horaire  text not null default 'Africa/Porto-Novo',
  devise          text not null default 'XOF',
  confirmation_auto      boolean not null default true,
  delai_annulation_h     int not null default 6,
  delai_min_reservation_h int not null default 2,
  delai_max_reservation_j int not null default 60,
  actif           boolean not null default true,
  created_at      timestamptz not null default now()
);

-- Abonnement (un par salon)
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
  montant         numeric(12,2) not null,
  devise          text not null default 'XOF',
  moyen           text,
  reference       text,
  statut          statut_paiement not null default 'en_attente',
  valide_par      uuid references profiles(id),
  created_at      timestamptz not null default now()
);

-- Équipe
create table coiffeurs (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id) on delete cascade,
  profile_id   uuid references profiles(id),
  nom          text not null,
  photo_url    text,
  specialites  text[] default '{}',
  actif        boolean not null default true
);

create table horaires_coiffeurs (
  id            uuid primary key default gen_random_uuid(),
  coiffeur_id   uuid not null references coiffeurs(id) on delete cascade,
  jour_semaine  smallint not null check (jour_semaine between 0 and 6), -- 0 = dimanche
  heure_debut   time not null,
  heure_fin     time not null,
  check (heure_fin > heure_debut)
);

create table indisponibilites (
  id           uuid primary key default gen_random_uuid(),
  coiffeur_id  uuid not null references coiffeurs(id) on delete cascade,
  debut        timestamptz not null,
  fin          timestamptz not null,
  motif        text,
  check (fin > debut)
);

-- Catalogue
create table services (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  categorie   text,
  nom         text not null,
  description text,
  duree_min   int not null check (duree_min > 0),
  prix        numeric(12,2) not null check (prix >= 0),
  actif       boolean not null default true
);

create table coiffeurs_services (
  coiffeur_id uuid references coiffeurs(id) on delete cascade,
  service_id  uuid references services(id) on delete cascade,
  primary key (coiffeur_id, service_id)
);

create table modeles (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  service_id  uuid references services(id) on delete set null,
  titre       text not null,
  description text,
  photos      text[] not null default '{}',
  duree_min   int,
  prix        numeric(12,2),
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Clients (propres à chaque salon)
create table clients (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  profile_id  uuid references profiles(id),
  nom         text not null,
  telephone   text not null,
  email       text,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (salon_id, telephone)
);

-- Rendez-vous
create table rendez_vous (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id) on delete cascade,
  client_id    uuid not null references clients(id),
  coiffeur_id  uuid not null references coiffeurs(id),
  service_id   uuid not null references services(id),
  modele_id    uuid references modeles(id),
  debut        timestamptz not null,
  fin          timestamptz not null,
  statut       statut_rdv not null default 'confirme',
  token_public uuid not null default gen_random_uuid(), -- lien d'annulation client
  created_at   timestamptz not null default now(),
  check (fin > debut),
  -- Interdit tout chevauchement pour un même coiffeur
  exclude using gist (
    coiffeur_id with =,
    tstzrange(debut, fin) with &&
  ) where (statut in ('en_attente', 'confirme'))
);

create index on rendez_vous (salon_id, debut);
create index on rendez_vous (coiffeur_id, debut);

-- Avis
create table avis (
  id              uuid primary key default gen_random_uuid(),
  salon_id        uuid not null references salons(id) on delete cascade,
  rendez_vous_id  uuid not null unique references rendez_vous(id) on delete cascade,
  note            smallint not null check (note between 1 and 5),
  commentaire     text,
  signale         boolean not null default false,
  created_at      timestamptz not null default now()
);

-- Journal des notifications
create table notifications (
  id              uuid primary key default gen_random_uuid(),
  salon_id        uuid not null references salons(id) on delete cascade,
  rendez_vous_id  uuid references rendez_vous(id) on delete set null,
  canal           text not null,       -- 'sms' | 'email' | 'whatsapp'
  type            text not null,       -- 'confirmation' | 'rappel' | 'annulation' | 'avis'
  statut          text not null default 'en_attente',
  envoye_le       timestamptz,
  created_at      timestamptz not null default now()
);
```

---

## 6. Sécurité et isolation (`0002_rls.sql`)

```sql
-- Fonctions utilitaires
create or replace function est_super_admin() returns boolean
language sql security definer stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super_admin');
$$;

create or replace function a_acces_salon(s uuid) returns boolean
language sql security definer stable as $$
  select
    est_super_admin()
    or exists (select 1 from salons   where id = s and proprietaire_id = auth.uid())
    or exists (select 1 from coiffeurs where salon_id = s and profile_id = auth.uid());
$$;

create or replace function est_proprietaire_salon(s uuid) returns boolean
language sql security definer stable as $$
  select est_super_admin()
      or exists (select 1 from salons where id = s and proprietaire_id = auth.uid());
$$;

-- Activer RLS partout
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

-- Salons : lecture publique des salons actifs, écriture par le propriétaire
create policy salons_lecture_publique on salons
  for select using (actif = true or a_acces_salon(id));
create policy salons_creation on salons
  for insert with check (proprietaire_id = auth.uid());
create policy salons_modification on salons
  for update using (est_proprietaire_salon(id));

-- Services : lecture publique (vitrine), écriture par le propriétaire
create policy services_lecture on services
  for select using (
    actif = true or a_acces_salon(salon_id)
  );
create policy services_ecriture on services
  for all using (est_proprietaire_salon(salon_id))
  with check (est_proprietaire_salon(salon_id));

-- Modèles : même logique que les services
create policy modeles_lecture on modeles
  for select using (actif = true or a_acces_salon(salon_id));
create policy modeles_ecriture on modeles
  for all using (est_proprietaire_salon(salon_id))
  with check (est_proprietaire_salon(salon_id));

-- Coiffeurs : lecture publique, écriture par le propriétaire
create policy coiffeurs_lecture on coiffeurs
  for select using (actif = true or a_acces_salon(salon_id));
create policy coiffeurs_ecriture on coiffeurs
  for all using (est_proprietaire_salon(salon_id))
  with check (est_proprietaire_salon(salon_id));

-- Clients et rendez-vous : jamais publics, accès équipe du salon uniquement
create policy clients_acces on clients
  for all using (a_acces_salon(salon_id)) with check (a_acces_salon(salon_id));
create policy rdv_acces on rendez_vous
  for all using (a_acces_salon(salon_id)) with check (a_acces_salon(salon_id));

-- Avis : lecture publique (hors signalés), écriture via le serveur
create policy avis_lecture on avis
  for select using (signale = false or a_acces_salon(salon_id));

-- Abonnements : visibles par le propriétaire, gérés par le super-admin
create policy abo_lecture on abonnements
  for select using (est_proprietaire_salon(salon_id));
create policy abo_admin on abonnements
  for all using (est_super_admin()) with check (est_super_admin());
create policy paiements_lecture on paiements_abonnement
  for select using (
    est_super_admin() or exists (
      select 1 from abonnements a
      where a.id = abonnement_id and est_proprietaire_salon(a.salon_id)
    )
  );
```

**À compléter avec le même schéma** (`a_acces_salon` en lecture, `est_proprietaire_salon` en écriture) pour : `horaires_coiffeurs`, `indisponibilites`, `coiffeurs_services`, `notifications`, `profiles` (chacun ne lit et ne modifie que son propre profil).

### Règles de sécurité importantes
1. **Les réservations publiques passent par le serveur** (`POST /api/reservations`) avec la clé `service_role`. Le client anonyme n'écrit jamais directement dans `rendez_vous` ni `clients`.
2. Le serveur doit **revérifier** : salon actif, abonnement non suspendu, créneau réellement libre, service rattaché au coiffeur.
3. La clé `service_role` n'est utilisée que dans du code serveur.
4. Le lien d'annulation client utilise `token_public` (jamais l'identifiant du rendez-vous).
5. Limiter le débit sur `/api/reservations` (par IP et par numéro de téléphone) pour éviter le spam.

---

## 7. Algorithme de calcul des créneaux (`lib/creneaux.ts`)

**Entrées** : `salon_id`, `service_id`, `date`, `coiffeur_id` (optionnel).
**Sortie** : liste de créneaux `{ debut, fin, coiffeur_id }`.

```
Pour chaque coiffeur éligible (actif, rattaché au service, ou celui choisi) :
  1. Récupérer ses plages horaires pour le jour_semaine de `date`.
  2. Convertir ces plages en intervalles datés dans le fuseau du salon, puis en UTC.
  3. Retirer :
       - les indisponibilités qui chevauchent la journée
       - les rendez-vous existants en statut en_attente ou confirme
  4. Dans chaque intervalle libre restant :
       - générer des créneaux de durée = service.duree_min
       - avec un pas de 15 ou 30 minutes entre les débuts possibles
  5. Filtrer selon les délais du salon :
       - début >= maintenant + delai_min_reservation_h
       - début <= maintenant + delai_max_reservation_j
Si aucun coiffeur n'est choisi : fusionner les créneaux et attribuer le coiffeur
libre (ou le moins chargé de la journée).
```

Points d'attention :
- Toujours raisonner en **UTC** pour le stockage et la comparaison, et convertir avec `date-fns-tz` pour l'affichage.
- La contrainte `exclude using gist` est le **dernier garde-fou** : si deux clients réservent au même instant, le second reçoit une erreur à gérer proprement (« ce créneau vient d'être pris »).
- Écrire des tests unitaires Vitest pour : journée vide, pause, congé, rendez-vous existant, service plus long que le créneau restant, changement d'heure.

---

## 8. Cycle de vie de l'abonnement (`lib/abonnement.ts` + cron)

```
Inscription du salon  → statut = essai, essai_fin = now() + 30 jours (1 mois gratuit)
Paiement validé       → statut = actif, periode_debut = now(), periode_fin = now() + 1 mois
J-3 avant periode_fin → envoi du rappel
periode_fin dépassée  → statut = en_retard (délai de grâce 5 jours)
Fin du délai de grâce → statut = suspendu (lecture seule, page publique désactivée)
Paiement validé       → retour immédiat à actif
```

Le cron `api/cron/abonnements` tourne chaque nuit, protégé par `CRON_SECRET`. Il met à jour les statuts et déclenche les rappels.

**MVP** : le super-admin valide les paiements à la main depuis `/admin` (création d'une ligne `paiements_abonnement` au statut `valide`, puis mise à jour de l'abonnement). Le webhook automatique viendra ensuite sans changer le modèle de données.

---

### Lancement automatique (`0012_taches_planifiees.sql`)

La base lance elle-même les tâches (Supabase Cron + pg_net), quel que soit l'hébergeur :

- toutes les 15 minutes : `/api/cron/rappels` ;
- chaque nuit à 01:00 UTC (02:00 à Porto-Novo) : `/api/cron/abonnements`.

L'adresse du site et `CRON_SECRET` sont rangés dans le coffre chiffré de Supabase (Vault).
Une seule commande par base, à relancer si l'adresse ou le secret changent :

```bash
npm run cron:configurer                              # local (le site doit tourner sur le port 3000)
npm run cron:configurer -- https://adresse-du-site   # production, avec les clés de la base en ligne
```

Tant que ce n'est pas fait, les tâches ne font rien. `npm run cron` reste disponible pour lancer les tâches à la main.

## 9. Ordre d'implémentation

### Étape 1 : Socle
- [ ] Créer le projet Next.js + Tailwind + TypeScript
- [ ] Créer le projet Supabase, exécuter `0001_schema.sql` et `0002_rls.sql`
- [ ] Authentification (inscription/connexion), création automatique du `profile`
- [ ] Création d'un salon + génération du `slug` + création de l'abonnement d'essai
- [ ] **Test d'isolation** : deux salons, vérifier qu'un propriétaire ne voit jamais l'autre

### Étape 2 : Configuration du salon
- [ ] CRUD services
- [ ] CRUD coiffeurs + horaires + indisponibilités
- [ ] CRUD modèles avec upload de photos (Supabase Storage, compression côté client)

### Étape 3 : Réservation
- [ ] `lib/creneaux.ts` + tests
- [ ] `GET /api/creneaux`
- [ ] Page publique `/{slug}` (vitrine + catalogue + « Réserver ce style »)
- [ ] Parcours `/{slug}/reserver` + `POST /api/reservations`
- [ ] Agenda du dashboard (jour/semaine, création manuelle, annulation)

### Étape 4 : Notifications et avis
- [ ] Abstraction `sendSms()` + journal `notifications`
- [ ] Confirmation à la réservation
- [ ] Cron de rappel (24 h avant)
- [ ] Lien d'avis après rendez-vous terminé + affichage de la note moyenne

### Étape 5 : Abonnement
- [ ] Page « Mon abonnement » côté propriétaire
- [ ] Tableau de bord super-admin (salons, statuts, validation des paiements)
- [ ] Cron de gestion des statuts + blocage des réservations pour salon suspendu

### Étape 6 : Finalisation
- [ ] Tests Playwright du parcours complet
- [ ] PWA (manifest, icônes)
- [ ] Sauvegardes, surveillance des erreurs
- [ ] Déploiement + salon pilote

---

## 10. Conventions

- Code et noms de tables en **français** cohérent avec ce document, ou tout en anglais : choisir une seule convention dès le départ.
- Toute requête métier filtre explicitement par `salon_id` en plus de la RLS (défense en profondeur).
- Aucune logique de disponibilité dupliquée côté client : le serveur est la seule source de vérité.
- Chaque migration SQL est un fichier numéroté dans `supabase/migrations/`.
- Les textes d'interface sont centralisés pour faciliter une future traduction.

---

## 11. Premier prompt à donner à Claude Code (exemple)

> Lis `cahier-des-charges.md` et `IMPLEMENTATION.md`. Initialise le projet Next.js avec TypeScript et Tailwind, configure Supabase, crée les migrations `0001_schema.sql` et `0002_rls.sql` à partir du document, puis implémente l'étape 1 (authentification, création de salon avec abonnement d'essai) et un test d'isolation entre deux salons.
