-- =============================================================================
-- Brendly : étape 4, notifications SMS et avis clients
--   * réglages du salon : délai du rappel, SMS au salon désactivable
--   * journal des notifications complet (F7.5) + anti-doublon en base
--   * avis : réservés aux rendez-vous terminés (R6) ; un avis signalé RESTE
--     visible jusqu'à la décision du super-admin (colonne masque, étape 5)
-- =============================================================================

alter table salons
  add column delai_rappel_h     int not null default 24 check (delai_rappel_h between 1 and 72),
  add column notifier_salon_sms boolean not null default true;

-- Journal des notifications -------------------------------------------------------
alter table notifications drop constraint notifications_type_check;
alter table notifications drop constraint notifications_statut_check;

alter table notifications
  add column destinataire   text not null default 'client' check (destinataire in ('client', 'salon')),
  add column telephone      text,
  add column contenu        text,
  add column erreur         text,
  add column tentatives     int not null default 0,
  add column fournisseur_id text,
  add constraint notifications_type_check check (type in (
    'demande',              -- client : demande reçue (validation manuelle)
    'confirmation',         -- client : rendez-vous confirmé
    'rappel',               -- client : rappel avant le rendez-vous
    'annulation',           -- client ou salon
    'deplacement',          -- client ou salon
    'avis',                 -- client : demande d'avis
    'nouvelle_reservation', -- salon
    'echeance'              -- salon : abonnement (étape 5)
  )),
  -- ignore = pas d'envoi (pas de consentement, pas de numéro, SMS salon désactivé)
  add constraint notifications_statut_check check (statut in ('en_attente', 'envoye', 'echec', 'ignore'));

-- Jamais deux fois le même message pour un rendez-vous (un déplacement peut se répéter).
create unique index notifications_une_fois
  on notifications (rendez_vous_id, type, canal, destinataire)
  where rendez_vous_id is not null and type <> 'deplacement';

create index on notifications (statut, created_at);
create index on notifications (rendez_vous_id);

-- Avis ------------------------------------------------------------------------------
alter table avis
  add column masque     boolean not null default false,
  add column signale_le timestamptz,
  add constraint avis_commentaire_longueur check (char_length(commentaire) <= 1000);

-- Lecture publique de tous les avis non masqués (même signalés) ; l'équipe voit tout.
drop policy avis_lecture on avis;
create policy avis_lecture on avis
  for select using (masque = false or public.a_acces_salon(salon_id));

-- Le propriétaire peut seulement signaler / retirer son signalement.
-- (création par le serveur ; masquage par le super-admin à l'étape 5)
create policy avis_signalement on avis
  for update using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

revoke insert, update, delete on avis from anon, authenticated;
grant update (signale, signale_le) on avis to authenticated;

-- R6 : un avis n'est possible que pour un rendez-vous terminé (même via le serveur).
create or replace function public.verifier_avis_rdv_termine()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.rendez_vous
    where id = new.rendez_vous_id and salon_id = new.salon_id and statut = 'termine'
  ) then
    raise exception 'Avis possible uniquement pour un rendez-vous terminé' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger avis_rdv_termine
  before insert on avis
  for each row execute function public.verifier_avis_rdv_termine();
