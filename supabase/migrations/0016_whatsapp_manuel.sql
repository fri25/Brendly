-- =============================================================================
-- Brendly : messages WhatsApp envoyés à la main par le salon (lien wa.me).
--
-- Le salon tape « WhatsApp » : l'ouverture du message est notée dans le journal
-- des notifications (canal « whatsapp_manuel », statut « envoye », envoye_le =
-- dernière ouverture). Sert au badge « Rappel envoyé » et à l'encart « À rappeler ».
--
-- Migration additive : la contrainte est élargie, aucune donnée n'est touchée.
-- Retour arrière (après avoir supprimé les lignes « whatsapp_manuel ») :
--   alter table notifications drop constraint notifications_canal_check;
--   alter table notifications add constraint notifications_canal_check
--     check (canal in ('sms', 'email', 'whatsapp'));
-- =============================================================================

alter table notifications drop constraint notifications_canal_check;
alter table notifications
  add constraint notifications_canal_check check (canal in ('sms', 'email', 'whatsapp', 'whatsapp_manuel'));

