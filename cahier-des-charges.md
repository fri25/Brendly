# Cahier des charges : Brendly, plateforme SaaS de gestion de salons de coiffure

**Nom du projet** : Brendly
**Version** : 1.0 (29 novembre 2026)
**Statut** : Brouillon à valider

---

## 1. Contexte et objectifs

### 1.1 Contexte
Les salons de coiffure gèrent encore leurs rendez-vous par appels, messages WhatsApp et carnets papier. Cela provoque des doubles réservations, des absences non prévenues (« no-shows »), un manque de visibilité sur l'activité et aucune vitrine claire des prestations.

### 1.2 Objectif général
Concevoir une plateforme web en **abonnement mensuel (SaaS)** permettant à plusieurs salons de coiffure de :
- recevoir des réservations en ligne,
- présenter leurs modèles de coiffures,
- gérer leur agenda, leurs services et leur équipe,
- fidéliser leurs clients.

### 1.3 Objectifs mesurables
- Réduire les doubles réservations à zéro (contrainte technique en base de données).
- Réduire les absences grâce aux rappels automatiques.
- Permettre à un salon d'être opérationnel (compte créé, services saisis, page publique active) en moins de 30 minutes.

---

## 2. Périmètre

### 2.1 MVP (version 1)
| Réf. | Module |
|---|---|
| M1 | Comptes, rôles et multi-salons |
| M2 | Gestion des services et tarifs |
| M3 | Gestion de l'équipe et des horaires |
| M4 | Catalogue de modèles de coiffures |
| M5 | Réservation en ligne |
| M6 | Agenda du salon |
| M7 | Notifications (confirmation et rappel) |
| M8 | Avis clients |
| M9 | Abonnement mensuel des salons |

### 2.2 Phase 2 (hors MVP)
- Acompte / paiement en ligne via Mobile Money
- Fiche client enrichie (historique, préférences, photos avant/après)
- Programme de fidélité (points, réductions, offre d'anniversaire)
- Vente de produits avec gestion de stock
- Statistiques (chiffre d'affaires, services populaires, heures creuses)
- Gestion du personnel (plannings détaillés, commissions)
- Notifications WhatsApp (si le MVP démarre avec le SMS seul)

### 2.3 Hors périmètre
- Application mobile native (le MVP est une application web responsive installable, de type PWA)
- Comptabilité complète
- Marketplace publique regroupant tous les salons (possible évolution)

---

## 3. Acteurs et rôles

| Rôle | Description | Droits principaux |
|---|---|---|
| **Super-admin** | L'équipe de la plateforme | Voir et gérer tous les salons, abonnements et paiements ; suspendre ou réactiver un salon |
| **Propriétaire** | Gérant d'un ou plusieurs salons | Gérer son salon (services, équipe, modèles, agenda), consulter ses avis, gérer son abonnement |
| **Coiffeur(se)** | Membre de l'équipe | Consulter son planning et ses rendez-vous, signaler ses indisponibilités |
| **Client** | Personne qui réserve | Parcourir les modèles, réserver, annuler, laisser un avis |

> Un client peut réserver **sans créer de compte** (nom + téléphone) pour limiter la friction. La création de compte reste optionnelle.

---

## 4. Exigences fonctionnelles

### M1. Comptes, rôles et multi-salons
- **F1.1** Inscription et connexion (email + mot de passe, ou téléphone + code).
- **F1.2** Un propriétaire peut créer un ou plusieurs salons.
- **F1.3** Chaque salon dispose d'une adresse publique unique : `/{slug-du-salon}`.
- **F1.4** Les données d'un salon sont strictement isolées de celles des autres salons.
- **F1.5** Le propriétaire peut inviter des coiffeurs et leur attribuer un accès limité.
- **F1.6** Le super-admin dispose d'un tableau de bord global.

### M2. Services et tarifs
- **F2.1** Créer, modifier, désactiver un service (nom, description, **durée en minutes**, prix).
- **F2.2** Organiser les services par catégorie (tresses, coupes, coloration, soins…).
- **F2.3** Associer un service à un ou plusieurs coiffeurs.

### M3. Équipe et horaires
- **F3.1** Créer les fiches coiffeurs (nom, photo, spécialités).
- **F3.2** Définir les horaires hebdomadaires de chaque coiffeur (par jour, avec plages multiples).
- **F3.3** Déclarer des indisponibilités (congés, pauses, absences ponctuelles).
- **F3.4** Définir les horaires d'ouverture du salon et les jours fériés de fermeture.

### M4. Catalogue de modèles
- **F4.1** Ajouter un modèle : titre, photo(s), description, service associé, prix, durée estimée.
- **F4.2** Afficher une galerie filtrable par catégorie.
- **F4.3** Bouton **« Réserver ce style »** qui préremplit la réservation (service, durée, prix).
- **F4.4** Activer/désactiver un modèle sans le supprimer.

### M5. Réservation en ligne
- **F5.1** Parcours client : choix du service (ou du modèle), du coiffeur (ou « sans préférence »), d'un créneau libre, puis saisie des coordonnées et confirmation.
- **F5.2** Les créneaux proposés tiennent compte de la durée du service, des horaires du coiffeur, des pauses, des indisponibilités et des rendez-vous existants.
- **F5.3** Impossible de réserver un créneau déjà pris (contrôle côté serveur et contrainte en base).
- **F5.4** Le client reçoit une confirmation avec un lien pour annuler ou modifier.
- **F5.5** Délai minimum de réservation et délai maximum à l'avance paramétrables par salon.
- **F5.6** Statuts d'un rendez-vous : `en_attente`, `confirmé`, `annulé`, `terminé`, `absent`.
- **F5.7** Option par salon : confirmation automatique ou validation manuelle par le salon.

### M6. Agenda du salon
- **F6.1** Vue jour et vue semaine, filtrable par coiffeur(se).
- **F6.2** Création d'un rendez-vous manuel (client venu sur place ou appelé par téléphone).
- **F6.3** Déplacement, modification, annulation d'un rendez-vous.
- **F6.4** Marquer un rendez-vous comme terminé ou « absent ».
- **F6.5** Blocage visuel des pauses et des congés.

### M7. Notifications
- **F7.1** Confirmation envoyée au client à la réservation.
- **F7.2** Rappel automatique avant le rendez-vous (délai paramétrable, par défaut 24 h).
- **F7.3** Notification au salon lors d'une nouvelle réservation ou d'une annulation.
- **F7.4** Canal du MVP : **SMS** (WhatsApp en phase 2). Email en complément gratuit.
- **F7.5** Journal des notifications envoyées (succès / échec).

### M8. Avis clients
- **F8.1** Après un rendez-vous « terminé », le client reçoit un lien pour noter (1 à 5) et commenter.
- **F8.2** Un seul avis par rendez-vous.
- **F8.3** Le propriétaire consulte les avis et peut signaler un avis abusif.
- **F8.4** Affichage de la note moyenne sur la page publique du salon.

### M9. Abonnement
- **F9.1** À l'inscription, chaque salon bénéficie d'une **période d'essai** de **1 mois (30 jours) gratuit** (durée paramétrable par le super-admin).
- **F9.2** Un seul plan donnant accès à **toutes** les fonctionnalités, prix mensuel fixe.
- **F9.3** Paiement mensuel par Mobile Money.
  - *MVP* : validation manuelle du paiement par le super-admin.
  - *Ensuite* : lien de paiement + validation automatique par webhook.
- **F9.4** Rappel d'échéance envoyé 3 jours avant la fin de la période.
- **F9.5** Délai de grâce après échéance (paramétrable, par défaut 5 jours), puis **suspension**.
- **F9.6** Salon suspendu : accès en lecture seule, page publique de réservation désactivée, **aucune donnée supprimée**.
- **F9.7** Réactivation immédiate après paiement.
- **F9.8** Le super-admin voit la liste des salons avec leur statut, leur prochaine échéance et l'historique des paiements.

---

## 5. Règles de gestion

| Réf. | Règle |
|---|---|
| R1 | Un créneau = durée du service ; deux rendez-vous d'un même coiffeur ne peuvent pas se chevaucher. |
| R2 | Un client ne peut annuler que jusqu'à X heures avant le rendez-vous (X paramétrable par salon, défaut 6 h). |
| R3 | Un rendez-vous ne peut être pris que dans les horaires d'un coiffeur, hors pauses et indisponibilités. |
| R4 | Un salon dont l'abonnement est `suspendu` ne reçoit plus de nouvelles réservations. |
| R5 | Les rendez-vous déjà pris avant une suspension restent visibles du salon. |
| R6 | Un avis n'est possible que pour un rendez-vous au statut `terminé`. |
| R7 | Tous les montants sont en **XOF (FCFA)** par défaut ; la devise est paramétrable par salon. |
| R8 | Les heures sont stockées en UTC et affichées dans le fuseau du salon (par défaut `Africa/Porto-Novo`). |

---

## 6. Exigences non fonctionnelles

- **Isolation des données** : un salon ne doit jamais accéder aux données d'un autre (contrôle au niveau de la base via Row Level Security).
- **Performance** : affichage des créneaux disponibles en moins de 2 secondes ; pages publiques légères pour des connexions mobiles moyennes.
- **Mobile d'abord** : interface pensée pour smartphone (majorité des clients), installable (PWA).
- **Sécurité** : HTTPS obligatoire, mots de passe hachés, protection contre les injections et le spam de réservation (limitation de débit, captcha si besoin).
- **Disponibilité** : objectif de 99 % de disponibilité ; sauvegardes quotidiennes de la base.
- **Confidentialité** : respect de la protection des données personnelles (téléphones, noms) ; consentement pour l'envoi de SMS ; possibilité de supprimer les données d'un client sur demande.
- **Langues** : interface en français ; structure prête pour l'ajout d'autres langues.
- **Accessibilité** : contrastes lisibles, boutons larges, formulaires simples.

---

## 7. Modèle de données (synthèse)

Entités principales : `profiles`, `salons`, `abonnements`, `paiements_abonnement`, `coiffeurs`, `horaires_coiffeurs`, `indisponibilites`, `services`, `modeles`, `clients`, `rendez_vous`, `avis`, `notifications`.

Le schéma SQL détaillé est dans le fichier **`IMPLEMENTATION.md`**.

---

## 8. Contraintes et choix techniques

| Domaine | Choix proposé |
|---|---|
| Front-end | Next.js (React) + Tailwind CSS, PWA |
| Back-end / base | Supabase (PostgreSQL, Auth, Storage, RLS) |
| Notifications | Fournisseur SMS local ou international, API WhatsApp Business en phase 2 |
| Paiement | Agrégateur Mobile Money (webhooks) |
| Tâches planifiées | Cron (rappels, échéances d'abonnement) |
| Hébergement | Vercel ou VPS avec Docker |
| Stockage images | Supabase Storage, images compressées côté client |

---

## 9. Planning prévisionnel (par étapes)

| Étape | Contenu | Livrable |
|---|---|---|
| 1 | Socle : base de données, authentification, multi-salons, isolation | Salons créables, données isolées |
| 2 | Services, équipe, horaires, catalogue de modèles | Salon configurable |
| 3 | Calcul des créneaux, page publique de réservation, agenda | Réservation de bout en bout |
| 4 | Notifications SMS, avis clients | Rappels et avis opérationnels |
| 5 | Abonnement (manuel puis automatique), tableau de bord super-admin | Plateforme commercialisable |
| 6 | Tests, correctifs, déploiement, salon pilote | Mise en production |

---

## 10. Risques et mesures

| Risque | Mesure |
|---|---|
| Fuite de données entre salons | RLS PostgreSQL + tests d'isolation automatisés |
| Doubles réservations | Contrainte d'exclusion en base + vérification serveur |
| Coût des SMS élevé | Rappels uniquement pour les rendez-vous confirmés, email en complément |
| Impayés d'abonnement | Rappel avant échéance, délai de grâce, suspension en lecture seule |
| Adoption faible par les salons | Essai gratuit, onboarding guidé, salon pilote avant le lancement large |
| Connexion mobile instable | Pages légères, images optimisées, PWA |

---

## 11. Critères d'acceptation du MVP

- [ ] Un propriétaire crée son salon et le configure sans aide technique.
- [ ] Un client réserve un créneau depuis son téléphone en moins de 2 minutes.
- [ ] Impossible de créer deux rendez-vous qui se chevauchent pour un même coiffeur.
- [ ] Les données d'un salon ne sont jamais visibles depuis un autre salon (test vérifié).
- [ ] Confirmation et rappel reçus par SMS.
- [ ] Un salon dont l'abonnement expire passe en suspension puis se réactive au paiement.
- [ ] Le super-admin voit tous les salons et leurs statuts.

---

## 12. Points à valider

1. **Prix de l'abonnement mensuel** (en FCFA).
2. **Fournisseur SMS** retenu et budget par SMS.
3. **Agrégateur de paiement** Mobile Money pour l'automatisation (phase 2 de l'abonnement).
4. **Nom de domaine** pour Brendly (`brendly.com`, `.bj`, `.africa`) et pseudos sur les réseaux sociaux : vérifier la disponibilité.
5. **Salon pilote** pour tester avant le lancement.
6. Confirmation ou validation manuelle des réservations par défaut ?
