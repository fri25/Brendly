-- =============================================================================
-- Brendly : liens courts des SMS (/r/{code} : rendez-vous, /a/{code} : avis)
-- Le lien complet (76 caractères) faisait passer les SMS de 1 à 2 segments facturés.
--
-- Le code donne les mêmes droits que token_public (annuler, déplacer) : il est
-- donc aléatoire et non devinable (12 caractères parmi 32 = 60 bits).
-- =============================================================================

-- 32 symboles sans l, o, 0, 1 (confusions) : 256 / 32 tombe juste, aucun biais.
create or replace function public.generer_code_court() returns text
language sql volatile
set search_path = ''
as $$
  select string_agg(
    substr('abcdefghijkmnpqrstuvwxyz23456789', (get_byte(o.octets, i) % 32) + 1, 1), '' order by i)
  from (select extensions.gen_random_bytes(12) as octets) o, generate_series(0, 11) as i;
$$;

-- Défaut « volatile » : chaque rendez-vous existant reçoit son propre code.
alter table rendez_vous
  add column code_court text not null default public.generer_code_court()
    check (code_court ~ '^[a-z2-9]{12}$');
alter table rendez_vous add constraint rendez_vous_code_court_unique unique (code_court);

-- Le code est fixé à la création : personne ne le change depuis le navigateur.
create or replace function public.verifier_code_court()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and new.code_court is distinct from old.code_court then
    raise exception 'Le code du lien ne se modifie pas' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger rdv_code_court_fixe
  before update of code_court on rendez_vous
  for each row execute function public.verifier_code_court();

-- Adresses prises par l'application depuis 0001 (cf. SLUGS_RESERVES, lib/slug.ts).
alter table salons add constraint salons_slug_reserve_2
  check (slug not in ('invitation', 'icones', 'hors-ligne', 'lien-invalide'));
