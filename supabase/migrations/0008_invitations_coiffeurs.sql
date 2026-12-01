-- =============================================================================
-- Brendly : invitation des coiffeurs et accès limité (cahier F1.5)
--
-- Parcours : le propriétaire génère un lien d'invitation depuis la fiche d'un
-- coiffeur et le partage (WhatsApp, copie). La personne invitée ouvre le lien,
-- se connecte ou crée son compte, puis accepte : son compte est relié à la
-- fiche (coiffeurs.profile_id). Les droits existants s'appliquent alors
-- (0002 / 0004 : ses rendez-vous, ses clients, ses indisponibilités).
--
-- Garde-fous :
--   * un lien = une fiche, à usage unique, valable 7 jours, révocable ;
--   * un propriétaire ne peut jamais relier lui-même un compte à une fiche
--     (sinon il pourrait ouvrir les données du salon à n'importe quel compte) :
--     il ne peut que retirer l'accès (profile_id → null) ;
--   * un compte ne peut être relié qu'à une seule fiche par salon.
-- =============================================================================

create table invitations_coiffeurs (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  coiffeur_id uuid not null unique references coiffeurs(id) on delete cascade,
  token       uuid not null unique default gen_random_uuid(),
  expire_le   timestamptz not null default now() + interval '7 days',
  cree_par    uuid references profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  check (expire_le > created_at)
);

create index on invitations_coiffeurs (salon_id);

-- La fiche invitée doit appartenir au salon de l'invitation.
create or replace function public.verifier_invitation_coiffeur()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.salon_du_coiffeur(new.coiffeur_id) is distinct from new.salon_id then
    raise exception 'Coiffeur hors du salon' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger invitation_coiffeur_coherente
  before insert or update on invitations_coiffeurs
  for each row execute function public.verifier_invitation_coiffeur();

alter table invitations_coiffeurs enable row level security;

-- Propriétaire uniquement ; l'acceptation passe par la fonction ci-dessous.
create policy invitations_proprietaire on invitations_coiffeurs
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- Salon suspendu : lecture seule (même règle que 0006).
create policy invitations_coiffeurs_lecture_seule_ajout on invitations_coiffeurs
  as restrictive for insert to authenticated with check (public.salon_modifiable(salon_id));
create policy invitations_coiffeurs_lecture_seule_modification on invitations_coiffeurs
  as restrictive for update to authenticated using (public.salon_modifiable(salon_id));

-- Un compte = au plus une fiche par salon.
create unique index coiffeurs_un_compte_par_salon
  on coiffeurs (salon_id, profile_id) where profile_id is not null;

-- -----------------------------------------------------------------------------
-- Verrou sur coiffeurs.profile_id pour les utilisateurs connectés :
-- on peut seulement le remettre à null (retirer l'accès).
-- Le serveur (service_role) et la fonction d'acceptation ne sont pas concernés.
-- -----------------------------------------------------------------------------
create or replace function public.verifier_profil_coiffeur()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and new.profile_id is not null
     and (tg_op = 'INSERT' or new.profile_id is distinct from old.profile_id) then
    raise exception 'Un compte ne se relie que par invitation' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger coiffeur_profil_verrouille
  before insert or update of profile_id on coiffeurs
  for each row execute function public.verifier_profil_coiffeur();

-- -----------------------------------------------------------------------------
-- Acceptation d'une invitation par l'utilisateur connecté.
-- Renvoie { statut, salon_id } ; statut ∈
--   ok | invalide (inconnue ou expirée) | deja_lie (fiche déjà reliée)
--   | proprietaire (c'est son propre salon) | deja_membre (déjà relié à une autre fiche du salon)
-- -----------------------------------------------------------------------------
create or replace function public.accepter_invitation_coiffeur(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  moi uuid := auth.uid();
  inv public.invitations_coiffeurs%rowtype;
begin
  if moi is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;

  select * into inv from public.invitations_coiffeurs
   where token = p_token and expire_le > now()
   for update;
  if not found then
    return jsonb_build_object('statut', 'invalide');
  end if;

  if exists (select 1 from public.salons where id = inv.salon_id and proprietaire_id = moi) then
    return jsonb_build_object('statut', 'proprietaire', 'salon_id', inv.salon_id);
  end if;

  if exists (select 1 from public.coiffeurs where salon_id = inv.salon_id and profile_id = moi) then
    return jsonb_build_object('statut', 'deja_membre', 'salon_id', inv.salon_id);
  end if;

  update public.coiffeurs
     set profile_id = moi
   where id = inv.coiffeur_id and profile_id is null;
  if not found then
    return jsonb_build_object('statut', 'deja_lie', 'salon_id', inv.salon_id);
  end if;

  -- Un simple client devient coiffeur ; un propriétaire garde son rôle.
  update public.profiles set role = 'coiffeur' where id = moi and role = 'client';

  delete from public.invitations_coiffeurs where id = inv.id;
  return jsonb_build_object('statut', 'ok', 'salon_id', inv.salon_id);
end;
$$;

revoke execute on function public.accepter_invitation_coiffeur(uuid) from public, anon;
grant  execute on function public.accepter_invitation_coiffeur(uuid) to authenticated;
