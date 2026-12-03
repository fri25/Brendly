-- Mot de passe oublié : adresse réservée et anti-spam.
alter table salons add constraint salons_slug_reserve_3 check (slug <> 'mot-de-passe');

create table demandes_mot_de_passe (
  id          bigint generated always as identity primary key,
  email_hash  text not null,
  ip_hash     text not null,
  created_at  timestamptz not null default now()
);
create index on demandes_mot_de_passe (email_hash, created_at);
create index on demandes_mot_de_passe (ip_hash, created_at);
-- Aucune policy : serveur uniquement.
alter table demandes_mot_de_passe enable row level security;

-- Suppression des données d'un client sur demande (cahier §6).
-- Les rendez-vous restent (agenda, notes) mais ne désignent plus personne.
alter table clients
  alter column telephone drop not null,
  add column supprime_le timestamptz,
  add constraint clients_telephone_requis check (telephone is not null or supprime_le is not null);

create or replace function public.supprimer_donnees_client(p_client_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.clients%rowtype;
begin
  -- Verrou : aucun rendez-vous ne peut être ajouté à ce client pendant l'opération.
  select * into c from public.clients where id = p_client_id for update;
  -- Même réponse pour « inexistant » et « à un autre salon ».
  if not found or not public.est_proprietaire_salon(c.salon_id) then
    return 'introuvable';
  end if;
  if c.supprime_le is not null then
    return 'ok';
  end if;
  if exists (
    select 1 from public.rendez_vous
    where client_id = c.id and statut in ('en_attente', 'confirme') and fin > now()
  ) then
    return 'rdv_a_venir';
  end if;

  -- Les messages au salon citent aussi le nom du client.
  update public.notifications n
     set contenu = null,
         telephone = case when n.destinataire = 'client' then null else n.telephone end,
         email = case when n.destinataire = 'client' then null else n.email end
    from public.rendez_vous r
   where r.id = n.rendez_vous_id and r.client_id = c.id;

  -- La note reste (moyenne du salon), le texte libre disparaît.
  update public.avis a
     set commentaire = null
    from public.rendez_vous r
   where r.id = a.rendez_vous_id and r.client_id = c.id;

  delete from public.tentatives_reservation
   where salon_id = c.salon_id and telephone = c.telephone;

  update public.clients
     set nom = 'Client supprimé', telephone = null, email = null, notes = null, profile_id = null,
         consentement_sms = false, consentement_sms_le = null, supprime_le = now()
   where id = c.id;
  return 'ok';
end;
$$;

revoke execute on function public.supprimer_donnees_client(uuid) from public, anon;
grant  execute on function public.supprimer_donnees_client(uuid) to authenticated;
