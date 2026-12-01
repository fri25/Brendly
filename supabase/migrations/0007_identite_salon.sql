-- =============================================================================
-- Brendly : identité visuelle des salons (refonte de l'interface client)
--   * photo de couverture (le logo existe déjà : salons.logo_url)
--   * couleur principale choisie dans une palette dont le contraste est vérifié
--     (lib/couleurs.ts + tests) : on stocke une clé, jamais une couleur libre
--   * numéro WhatsApp, ordre d'affichage des catégories de prestations
-- Les photos sont rangées dans {salon_id}/salon/… (policies de stockage existantes).
-- =============================================================================

alter table salons
  add column couverture_url   text check (char_length(couverture_url) <= 200),
  add column couleur          text not null default 'framboise'
    check (couleur in ('framboise', 'bordeaux', 'terracotta', 'ocre', 'emeraude', 'petrole', 'indigo', 'prune')),
  add column whatsapp         text check (whatsapp ~ '^\+[0-9]{8,15}$'),
  add column ordre_categories text[] not null default '{}'
    check (cardinality(ordre_categories) <= 30),
  add constraint salons_logo_longueur check (char_length(logo_url) <= 200),
  add constraint salons_description_longueur check (char_length(description) <= 600),
  add constraint salons_adresse_longueur check (char_length(adresse) <= 200);
