-- Tâches planifiées lancées par la base elle-même (Supabase Cron).
-- Ça marche quel que soit l'hébergeur du site (Vercel, VPS…).
--
-- Toutes les 15 minutes : /api/cron/rappels (rappels, demandes d'avis, relances).
-- Chaque nuit à 01:00 UTC (02:00 à Porto-Novo) : /api/cron/abonnements.
--
-- L'adresse du site et CRON_SECRET sont rangés dans le coffre chiffré (Vault),
-- jamais dans ce fichier. Tant qu'ils ne sont pas renseignés (script
-- `npm run cron:configurer`), les tâches ne font rien.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Appelle une route /api/cron/<tache> du site.
create or replace function public.appeler_tache(p_tache text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if p_tache not in ('rappels', 'abonnements') then
    raise exception 'Tâche inconnue : %', p_tache;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'brendly_app_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'brendly_cron_secret';
  if v_url is null or v_secret is null then
    return; -- pas encore configuré
  end if;

  perform net.http_get(
    url := rtrim(v_url, '/') || '/api/cron/' || p_tache,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 60000
  );
end;
$$;

-- Enregistre (ou remplace) l'adresse du site et le secret dans le coffre.
create or replace function public.configurer_taches(p_url text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_url !~ '^https?://' or char_length(coalesce(p_secret, '')) < 16 then
    raise exception 'Adresse ou secret invalide';
  end if;

  select id into v_id from vault.secrets where name = 'brendly_app_url';
  if v_id is null then
    perform vault.create_secret(p_url, 'brendly_app_url');
  else
    perform vault.update_secret(v_id, p_url);
  end if;

  v_id := null;
  select id into v_id from vault.secrets where name = 'brendly_cron_secret';
  if v_id is null then
    perform vault.create_secret(p_secret, 'brendly_cron_secret');
  else
    perform vault.update_secret(v_id, p_secret);
  end if;
end;
$$;

-- Personne d'autre que le serveur (clé service_role) ne peut les appeler.
revoke execute on function public.appeler_tache(text) from public, anon, authenticated;
revoke execute on function public.configurer_taches(text, text) from public, anon, authenticated;
grant execute on function public.configurer_taches(text, text) to service_role;

select cron.schedule('brendly-rappels', '*/15 * * * *', $$select public.appeler_tache('rappels')$$);
select cron.schedule('brendly-abonnements', '0 1 * * *', $$select public.appeler_tache('abonnements')$$);
