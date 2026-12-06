-- Comptes Mobile Money de Brendly, affichés aux salons sur la page « Abonnement »
-- (numéro, bénéficiaire et code USSD facultatif par moyen de paiement).
-- Saisis par le super-admin ; lisibles par tous comme le reste des paramètres.
--   [{ "moyen": "mtn_momo", "numero": "+22901…", "beneficiaire": "Brendly", "ussd": "*880#" }, …]

alter table parametres_plateforme
  add column comptes_paiement jsonb not null default '[]'::jsonb
  check (jsonb_typeof(comptes_paiement) = 'array' and jsonb_array_length(comptes_paiement) <= 10);
