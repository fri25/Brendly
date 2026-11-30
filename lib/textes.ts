/**
 * Textes d'interface centralisés (prépare une future traduction).
 */
export const t = {
  app: {
    nom: "Brendly",
    slogan: "La réservation en ligne pour votre salon de coiffure",
  },
  accueil: {
    titre: "Vos clients réservent en ligne, vous gérez votre agenda sans effort.",
    description:
      "Services, équipe, catalogue de modèles, rappels SMS et avis : tout votre salon au même endroit. 1 mois d'essai gratuit.",
    ctaInscription: "Créer mon salon",
    ctaConnexion: "J'ai déjà un compte",
  },
  auth: {
    inscriptionTitre: "Créer un compte",
    connexionTitre: "Se connecter",
    nom: "Votre nom",
    email: "Adresse email",
    motDePasse: "Mot de passe",
    motDePasseAide: "8 caractères minimum",
    boutonInscription: "Créer mon compte",
    boutonConnexion: "Se connecter",
    dejaInscrit: "Déjà un compte ?",
    pasEncoreInscrit: "Pas encore de compte ?",
    lienConnexion: "Se connecter",
    lienInscription: "Créer un compte",
    deconnexion: "Se déconnecter",
    verifierEmail:
      "Compte créé. Consultez votre boîte email pour confirmer votre adresse, puis connectez-vous.",
    erreurIdentifiants: "Email ou mot de passe incorrect.",
    erreurEmailPris: "Un compte existe déjà avec cette adresse email.",
    erreurGenerique: "Une erreur est survenue. Réessayez dans un instant.",
  },
  validation: {
    nomRequis: "Indiquez votre nom.",
    emailInvalide: "Adresse email invalide.",
    motDePasseCourt: "Le mot de passe doit contenir au moins 8 caractères.",
    nomSalonCourt: "Le nom du salon doit contenir au moins 2 caractères.",
    nomSalonLong: "Le nom du salon ne doit pas dépasser 100 caractères.",
    villeRequise: "Indiquez la ville.",
    telephoneInvalide: "Numéro de téléphone invalide.",
  },
  dashboard: {
    titre: "Mes salons",
    aucunSalon: "Vous n'avez pas encore de salon.",
    creerSalon: "Créer un salon",
    adressePublique: "Adresse publique",
    essaiJusquau: "Essai gratuit jusqu'au",
  },
  salon: {
    nouveauTitre: "Créer mon salon",
    nouveauDescription: "Votre salon bénéficie d'un mois d'essai gratuit, sans engagement.",
    nom: "Nom du salon",
    ville: "Ville",
    telephone: "Téléphone du salon",
    telephoneAide: "Ex. : +229 01 23 45 67 89",
    bouton: "Créer le salon",
    erreurCreation: "Impossible de créer le salon. Réessayez.",
  },
  abonnement: {
    essai: "Essai gratuit",
    actif: "Actif",
    en_retard: "Paiement en retard",
    suspendu: "Suspendu",
  },
  commun: {
    enCours: "Patientez…",
    retour: "Retour",
    bientot: "Bientôt disponible.",
  },
} as const;
