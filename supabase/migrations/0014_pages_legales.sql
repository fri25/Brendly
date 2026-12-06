-- Pages légales : /mentions-legales ne doit pas pouvoir devenir l'adresse d'un salon
-- (/cgu et /confidentialite sont déjà réservées par 0001).
alter table salons add constraint salons_slug_reserve_4 check (slug <> 'mentions-legales');
