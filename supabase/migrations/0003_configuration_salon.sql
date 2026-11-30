-- =============================================================================
-- Brendly : étape 2, configuration du salon
--   * horaires d'ouverture et fermetures du salon (cahier F3.4)
--   * pas de chevauchement entre plages horaires d'un même jour
--   * remplacement atomique des horaires hebdomadaires (RPC)
--   * stockage des photos (bucket « salons », un dossier par salon)
-- =============================================================================

-- Les heures (type time) deviennent des intervalles comparables :
-- 08:00-12:00 → [2000-01-01 08:00, 2000-01-01 12:00)
create or replace function public.plage_horaire(debut time, fin time) returns tsrange
language sql immutable parallel safe
set search_path = ''
as $$
  select tsrange(date '2000-01-01' + debut, date '2000-01-01' + fin, '[)');
$$;

-- Horaires des coiffeurs : interdit deux plages qui se chevauchent le même jour.
alter table horaires_coiffeurs
  add constraint horaires_coiffeurs_sans_chevauchement
  exclude using gist (
    coiffeur_id with =,
    jour_semaine with =,
    public.plage_horaire(heure_debut, heure_fin) with &&
  );

-- Horaires d'ouverture du salon -------------------------------------------------
create table horaires_salon (
  id            uuid primary key default gen_random_uuid(),
  salon_id      uuid not null references salons(id) on delete cascade,
  jour_semaine  smallint not null check (jour_semaine between 0 and 6), -- 0 = dimanche
  heure_debut   time not null,
  heure_fin     time not null,
  check (heure_fin > heure_debut),
  exclude using gist (
    salon_id with =,
    jour_semaine with =,
    public.plage_horaire(heure_debut, heure_fin) with &&
  )
);

create index on horaires_salon (salon_id, jour_semaine);

-- Fermetures exceptionnelles (jours fériés, congés du salon), en dates locales du salon.
create table fermetures_salon (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references salons(id) on delete cascade,
  date_debut  date not null,
  date_fin    date not null, -- inclusive
  motif       text check (char_length(motif) <= 200),
  check (date_fin >= date_debut)
);

create index on fermetures_salon (salon_id, date_debut);

alter table horaires_salon   enable row level security;
alter table fermetures_salon enable row level security;

-- Horaires d'ouverture : publics (affichés sur la page du salon).
create policy horaires_salon_lecture on horaires_salon
  for select using (true);
create policy horaires_salon_ecriture on horaires_salon
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- Fermetures : équipe du salon (le calcul des créneaux publics se fait côté serveur).
create policy fermetures_lecture on fermetures_salon
  for select using (public.a_acces_salon(salon_id));
create policy fermetures_ecriture on fermetures_salon
  for all using (public.est_proprietaire_salon(salon_id))
  with check (public.est_proprietaire_salon(salon_id));

-- =============================================================================
-- Remplacement atomique des horaires hebdomadaires
-- security invoker : la RLS de l'appelant s'applique en plus du contrôle explicite.
-- p_plages = [{"jour": 1, "debut": "09:00", "fin": "13:00"}, …]
-- =============================================================================

create or replace function public.remplacer_horaires_coiffeur(p_coiffeur_id uuid, p_plages jsonb)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if not public.est_proprietaire_salon(public.salon_du_coiffeur(p_coiffeur_id)) then
    raise exception 'acces_refuse' using errcode = '42501';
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

  delete from public.horaires_salon where salon_id = p_salon_id;

  insert into public.horaires_salon (salon_id, jour_semaine, heure_debut, heure_fin)
  select p_salon_id, (p ->> 'jour')::smallint, (p ->> 'debut')::time, (p ->> 'fin')::time
  from jsonb_array_elements(coalesce(p_plages, '[]'::jsonb)) as p;
end;
$$;

revoke execute on function public.remplacer_horaires_coiffeur(uuid, jsonb) from public, anon;
revoke execute on function public.remplacer_horaires_salon(uuid, jsonb)    from public, anon;
grant  execute on function public.remplacer_horaires_coiffeur(uuid, jsonb) to authenticated;
grant  execute on function public.remplacer_horaires_salon(uuid, jsonb)    to authenticated;

-- =============================================================================
-- Stockage des photos
-- Chemins : {salon_id}/modeles/{uuid}.webp et {salon_id}/coiffeurs/{uuid}.webp
-- Lecture publique (vitrine) ; écriture réservée au propriétaire du salon.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salons', 'salons', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Conversion sûre : un nom de dossier qui n'est pas un uuid donne null (donc refus).
create or replace function public.texte_en_uuid(t text) returns uuid
language plpgsql immutable
set search_path = ''
as $$
begin
  return t::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

create or replace function public.salon_du_fichier(nom text) returns uuid
language sql immutable
set search_path = ''
as $$
  select public.texte_en_uuid(split_part(nom, '/', 1));
$$;

create policy photos_salon_lecture on storage.objects
  for select to authenticated
  using (bucket_id = 'salons' and public.est_proprietaire_salon(public.salon_du_fichier(name)));
create policy photos_salon_ajout on storage.objects
  for insert to authenticated
  with check (bucket_id = 'salons' and public.est_proprietaire_salon(public.salon_du_fichier(name)));
create policy photos_salon_modification on storage.objects
  for update to authenticated
  using (bucket_id = 'salons' and public.est_proprietaire_salon(public.salon_du_fichier(name)))
  with check (bucket_id = 'salons' and public.est_proprietaire_salon(public.salon_du_fichier(name)));
create policy photos_salon_suppression on storage.objects
  for delete to authenticated
  using (bucket_id = 'salons' and public.est_proprietaire_salon(public.salon_du_fichier(name)));
