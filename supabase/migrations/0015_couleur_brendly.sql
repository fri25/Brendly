-- =============================================================================
-- Brendly : le violet du logo rejoint la palette des salons et devient la
-- couleur par défaut des nouveaux salons (cf. lib/couleurs.ts).
-- Les salons existants gardent la couleur enregistrée.
-- =============================================================================

alter table salons drop constraint if exists salons_couleur_check;
alter table salons
  add constraint salons_couleur_check
    check (couleur in ('brendly', 'framboise', 'bordeaux', 'terracotta', 'ocre', 'emeraude', 'petrole', 'indigo', 'prune')),
  alter column couleur set default 'brendly';
