-- Notifications par email (F7.4), en complément des SMS.
alter table notifications
  add column email text check (char_length(email) <= 320),
  add column objet text check (char_length(objet) <= 200);
